import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository } from 'typeorm';
import {
  buildBaseSlug,
  generateUniqueSlug,
} from '../../common/utils/slug.util';
import {
  assertTranslations,
  currentLang,
  mergeTranslations,
  pickTranslation,
} from '../../common/utils/translation.util';
import { ProductQueryDto } from '../products/dto/product-query.dto';
import {
  CatalogPage,
  ProductCatalogService,
} from '../products/product-catalog.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';
import { Category, CategoryTranslation } from './entities/category.entity';

export interface CategoryCard {
  id: string;
  slug: string;
  name: string;
  image: string | null;
}

export interface CategoryNode extends CategoryCard {
  children: CategoryCard[];
}

export interface CategoryPage extends CatalogPage {
  category: CategoryNode & {
    description: string | null;
    parent: CategoryCard | null;
  };
}

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly repo: Repository<Category>,
    private readonly catalog: ProductCatalogService,
  ) {}

  // ---------------------------------------------------------------------
  // Admin
  // ---------------------------------------------------------------------

  /** Every category with all its translations, parents first. */
  findAllForAdmin(): Promise<Category[]> {
    return this.repo.find({
      relations: { translations: true },
      order: { order: 'ASC', createdAt: 'ASC' },
    });
  }

  async create(dto: CreateCategoryDto): Promise<Category> {
    assertTranslations(dto.translations);
    if (dto.parentId) await this.assertValidParent(dto.parentId);

    const slug = await generateUniqueSlug(
      this.repo,
      buildBaseSlug(dto.slug, dto.translations, 'category'),
    );
    const saved = await this.repo.save(
      this.repo.create({
        ...dto,
        slug,
        parentId: dto.parentId ?? null,
        translations: dto.translations as DeepPartial<CategoryTranslation>[],
      } as DeepPartial<Category>),
    );
    return this.findOneForAdmin(saved.id);
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<Category> {
    const category = await this.findOneForAdmin(id);
    if (dto.translations) assertTranslations(dto.translations);
    if (dto.parentId) await this.assertValidParent(dto.parentId, id);

    const { translations, slug, ...fields } = dto;
    // `undefined` means "not sent"; `null` clears optional fields.
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined)
        (category as unknown as Record<string, unknown>)[key] = value;
    }
    if (slug && slug !== category.slug) {
      category.slug = await generateUniqueSlug(this.repo, slug, id);
    }
    if (translations) {
      category.translations = mergeTranslations(
        category.translations,
        translations as Array<
          Partial<CategoryTranslation> & { languageCode: string }
        >,
      );
    }
    await this.repo.save(category);
    return this.findOneForAdmin(id);
  }

  /** Its products stay, without a category. */
  async remove(id: string): Promise<{ deleted: true; id: string }> {
    await this.repo.remove(await this.findOneForAdmin(id));
    return { deleted: true, id };
  }

  // ---------------------------------------------------------------------
  // Storefront
  // ---------------------------------------------------------------------

  /** Active categories as a tree, in the request language. */
  async tree(): Promise<CategoryNode[]> {
    const all = await this.activeCategories();
    return all
      .filter((c) => !c.parentId)
      .map((parent) => ({
        ...this.toCard(parent),
        children: all
          .filter((c) => c.parentId === parent.id)
          .map((c) => this.toCard(c)),
      }));
  }

  /** Categories with a home row, each with the ids its products may be in. */
  async findForHome(): Promise<
    { card: CategoryCard; categoryIds: string[] }[]
  > {
    const all = await this.activeCategories();
    return all
      .filter((c) => c.showInHome && !c.parentId)
      .map((c) => ({
        card: this.toCard(c),
        categoryIds: [
          c.id,
          ...all.filter((child) => child.parentId === c.id).map((x) => x.id),
        ],
      }));
  }

  async findBySlug(
    slug: string,
    query: ProductQueryDto,
  ): Promise<CategoryPage> {
    const all = await this.activeCategories();
    const category = all.find((c) => c.slug === slug);
    if (!category) throw new NotFoundException();

    const children = all.filter((c) => c.parentId === category.id);
    const parent = all.find((c) => c.id === category.parentId) ?? null;
    // Browsing a parent also shows the products of its sub-categories.
    const page = await this.catalog.list(query, {
      categoryIds: [category.id, ...children.map((c) => c.id)],
    });

    return {
      ...page,
      category: {
        ...this.toCard(category),
        description:
          pickTranslation(category.translations)?.description ?? null,
        parent: parent && this.toCard(parent),
        children: children.map((c) => this.toCard(c)),
      },
    };
  }

  sitemapEntries(): Promise<Pick<Category, 'slug' | 'updatedAt'>[]> {
    return this.repo.find({
      where: { isActive: true },
      select: { slug: true, updatedAt: true },
    });
  }

  // ---------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------

  /** A child of a hidden category is hidden too. */
  private async activeCategories(): Promise<Category[]> {
    const active = await this.repo.find({
      where: { isActive: true },
      relations: { translations: true },
      order: { order: 'ASC', createdAt: 'ASC' },
    });
    const ids = new Set(active.map((c) => c.id));
    return active.filter((c) => !c.parentId || ids.has(c.parentId));
  }

  private async findOneForAdmin(id: string): Promise<Category> {
    const category = await this.repo.findOne({
      where: { id },
      relations: { translations: true },
    });
    if (!category) throw new NotFoundException();
    return category;
  }

  /** The tree is two levels deep: a parent must itself be top-level. */
  private async assertValidParent(
    parentId: string,
    selfId?: string,
  ): Promise<void> {
    if (parentId === selfId) {
      throw new BadRequestException('A category cannot be its own parent');
    }
    const parent = await this.repo.findOneBy({ id: parentId });
    if (!parent) throw new BadRequestException('Parent category not found');
    if (parent.parentId) {
      throw new BadRequestException(
        'Sub-categories cannot have their own children',
      );
    }
    if (selfId && (await this.repo.existsBy({ parentId: selfId }))) {
      throw new BadRequestException(
        'A category with sub-categories cannot become a child',
      );
    }
  }

  private toCard(category: Category): CategoryCard {
    return {
      id: category.id,
      slug: category.slug,
      name:
        pickTranslation(category.translations, currentLang())?.name ??
        category.slug,
      image: category.image,
    };
  }
}
