import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { I18nService } from 'nestjs-i18n';
import { DeepPartial, Not, Repository } from 'typeorm';
import {
  buildBaseSlug,
  generateUniqueSlug,
} from '../../common/utils/slug.util';
import {
  assertTranslations,
  currentLang,
  mergeTranslations,
} from '../../common/utils/translation.util';
import { Category } from '../categories/entities/category.entity';
import {
  CreateProductDto,
  QuickEditProductDto,
  UpdateProductDto,
} from './dto/product.dto';
import { Product, ProductTranslation } from './entities/product.entity';
import { ProductCatalogService } from './product-catalog.service';
import { ProductDetails, ProductView, toProductDetails } from './product-view';

const SIMILAR_LIMIT = 10;

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly repo: Repository<Product>,
    private readonly catalog: ProductCatalogService,
    private readonly i18n: I18nService,
  ) {}

  // ---------------------------------------------------------------------
  // Admin
  // ---------------------------------------------------------------------

  async create(dto: CreateProductDto): Promise<Product> {
    assertTranslations(dto.translations);
    await this.assertCategory(dto.categoryId);
    await this.assertSkuFree(dto.sku);

    const { translations, slug, ...fields } = dto;
    const saved = await this.repo.save(
      this.repo.create({
        ...fields,
        discountPrice: dto.discountPrice || null,
        slug: await generateUniqueSlug(
          this.repo,
          buildBaseSlug(slug, translations, 'product'),
        ),
        translations: translations as DeepPartial<ProductTranslation>[],
      } as DeepPartial<Product>),
    );
    return this.findOneForAdmin(saved.id);
  }

  async update(id: string, dto: UpdateProductDto): Promise<Product> {
    const product = await this.findOneForAdmin(id);
    const { translations, slug, ...fields } = dto;

    if (translations) assertTranslations(translations);
    if (fields.categoryId) await this.assertCategory(fields.categoryId);
    await this.assertSkuFree(fields.sku, id);

    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined)
        (product as unknown as Record<string, unknown>)[key] = value;
    }
    if (dto.discountPrice !== undefined)
      product.discountPrice = dto.discountPrice || null;
    if (slug && slug !== product.slug) {
      product.slug = await generateUniqueSlug(this.repo, slug, id);
    }
    if (translations) {
      product.translations = mergeTranslations(
        product.translations,
        translations as Array<
          Partial<ProductTranslation> & { languageCode: string }
        >,
      );
    }

    await this.repo.save(product);
    return this.findOneForAdmin(id);
  }

  async quickEdit(id: string, dto: QuickEditProductDto): Promise<Product> {
    const patch = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    );
    if (Object.keys(patch).length) await this.repo.update(id, patch);
    return this.findOneForAdmin(id);
  }

  /** Orders keep their own copy of what was bought, so deleting is safe. */
  async remove(id: string): Promise<{ deleted: true; id: string }> {
    await this.repo.remove(await this.findOneForAdmin(id));
    return { deleted: true, id };
  }

  /** Full product with every translation, for the editor. */
  async findOneForAdmin(id: string): Promise<Product> {
    const product = await this.repo.findOne({
      where: { id },
      relations: { translations: true },
    });
    if (!product) throw new NotFoundException();
    return product;
  }

  // ---------------------------------------------------------------------
  // Storefront
  // ---------------------------------------------------------------------

  async findOneBySlug(slug: string): Promise<ProductDetails> {
    const product = await this.repo.findOne({
      where: { slug, isActive: true },
      relations: { translations: true, category: { translations: true } },
    });
    if (!product) throw new NotFoundException();
    return toProductDetails(product, currentLang());
  }

  /** Other products of the same category. */
  async findSimilar(id: string): Promise<ProductView[]> {
    const product = await this.repo.findOneBy({ id });
    if (!product?.categoryId) return [];
    const page = await this.catalog.list(
      { page: 1, limit: SIMILAR_LIMIT },
      { categoryIds: [product.categoryId], excludeId: id },
    );
    return page.data;
  }

  /** Slugs for the storefront sitemap. */
  sitemapEntries(): Promise<
    Pick<Product, 'slug' | 'updatedAt' | 'mainImage'>[]
  > {
    return this.repo.find({
      where: { isActive: true },
      select: { slug: true, updatedAt: true, mainImage: true },
      order: { updatedAt: 'DESC' },
    });
  }

  // ---------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------

  private async assertCategory(id: string): Promise<void> {
    if (!(await this.repo.manager.existsBy(Category, { id })))
      throw new BadRequestException('Category not found');
  }

  private async assertSkuFree(
    sku: string | null | undefined,
    exceptId?: string,
  ): Promise<void> {
    if (!sku) return;
    const taken = await this.repo.existsBy({
      sku,
      ...(exceptId ? { id: Not(exceptId) } : {}),
    });
    if (taken) throw new ConflictException(this.i18n.t('error.DUPLICATE_SKU'));
  }
}
