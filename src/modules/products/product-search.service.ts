import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  bestRankSql,
  matchesAllSql,
  normalizedSql,
  parseSearch,
  searchParams,
} from '../../common/utils/search.util';
import {
  currentLang,
  pickTranslation,
} from '../../common/utils/translation.util';
import {
  Category,
  CategoryTranslation,
} from '../categories/entities/category.entity';
import { ProductCatalogService } from './product-catalog.service';
import { ProductView } from './product-view';

const PRODUCT_LIMIT = 6;
const CATEGORY_LIMIT = 3;

export interface SearchSuggestions {
  products: ProductView[];
  /** Every product matching the term, for "view all results". */
  total: number;
  categories: {
    id: string;
    slug: string;
    name: string;
    image: string | null;
  }[];
}

/** Header search: best product matches plus categories whose name matches. */
@Injectable()
export class ProductSearchService {
  constructor(
    private readonly catalog: ProductCatalogService,
    @InjectRepository(Category)
    private readonly categories: Repository<Category>,
  ) {}

  async suggest(term: string): Promise<SearchSuggestions> {
    const search = parseSearch(term);
    if (!search || search.phrase.length < 2) {
      return { products: [], total: 0, categories: [] };
    }
    const [products, categories] = await Promise.all([
      this.catalog.list({ searchTerm: term, page: 1, limit: PRODUCT_LIMIT }),
      this.matchingCategories(term),
    ]);
    return {
      products: products.data,
      total: products.meta.totalItems,
      categories,
    };
  }

  private async matchingCategories(term: string) {
    const search = parseSearch(term);
    if (!search) return [];
    const qb = this.categories.createQueryBuilder('category');
    const matching = qb
      .subQuery()
      .select('1')
      .from(CategoryTranslation, 'ct')
      .where('ct.category = category.id')
      .andWhere(matchesAllSql(normalizedSql('"ct"."name"')))
      .getQuery();
    const rows = await qb
      .select('category.id', 'id')
      .addSelect(
        bestRankSql(qb, '"ct"."name"', (sub) =>
          sub
            .from(CategoryTranslation, 'ct')
            .where('ct.category = category.id'),
        ),
        'rank',
      )
      .where('category.isActive = true')
      .andWhere(`EXISTS ${matching}`)
      .setParameters(searchParams(search))
      .orderBy('rank', 'ASC')
      .limit(CATEGORY_LIMIT)
      .getRawMany<{ id: string }>();

    const ids = rows.map((row) => row.id);
    const found = ids.length
      ? await this.categories.find({
          where: { id: In(ids) },
          relations: { translations: true },
        })
      : [];
    const lang = currentLang();
    return ids
      .map((id) => found.find((c) => c.id === id))
      .filter((c): c is Category => !!c)
      .map((c) => ({
        id: c.id,
        slug: c.slug,
        name: pickTranslation(c.translations, lang)?.name ?? c.slug,
        image: c.image,
      }));
  }
}
