import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PaginationMeta } from '../../common/interfaces/api-response.interface';
import {
  bestRankSql,
  matchesAllSql,
  normalizedSql,
  parseSearch,
  searchParams,
} from '../../common/utils/search.util';
import { currentLang } from '../../common/utils/translation.util';
import { CategoryTranslation } from '../categories/entities/category.entity';
import {
  ProductQueryDto,
  ProductSortOrder,
  StockFilter,
} from './dto/product-query.dto';
import { Product, ProductTranslation } from './entities/product.entity';
import { ProductView, toProductView } from './product-view';

/** At or below this many pieces a product counts as running out. */
export const LOW_STOCK = 5;

const HAS_DISCOUNT =
  '("product"."discountPrice" > 0 AND "product"."discountPrice" < "product"."price")';
/** Price a shopper actually pays. */
const EFFECTIVE_PRICE = `CASE WHEN ${HAS_DISCOUNT} THEN "product"."discountPrice" ELSE "product"."price" END`;
const SAVING = `CASE WHEN ${HAS_DISCOUNT} THEN 1 - "product"."discountPrice" / "product"."price" ELSE 0 END`;

export interface CatalogScope {
  /** Restrict to products in any of these categories. */
  categoryIds?: string[];
  /** Admin listings also see hidden products. */
  includeInactive?: boolean;
  excludeId?: string;
  stock?: StockFilter;
}

export interface CatalogPage {
  data: ProductView[];
  meta: PaginationMeta;
}

/**
 * The single product listing engine behind the shop, category pages, search,
 * the home page and the admin table.
 */
@Injectable()
export class ProductCatalogService {
  constructor(
    @InjectRepository(Product)
    private readonly repo: Repository<Product>,
  ) {}

  async list(
    query: ProductQueryDto,
    scope: CatalogScope = {},
  ): Promise<CatalogPage> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const base = this.baseQuery(query, scope);

    const [total, idRows] = await Promise.all([
      base.clone().getCount(),
      this.applySort(
        base.clone().select('product.id', 'id'),
        this.resolveSort(query),
        !!scope.includeInactive,
      )
        .offset((page - 1) * limit)
        .limit(limit)
        .getRawMany<{ id: string }>(),
    ]);

    const data = await this.loadByIds(idRows.map((r) => r.id));
    return { data, meta: buildPaginationMeta(total, page, limit, data.length) };
  }

  /** Loads product cards in the given order, in the request language. */
  async loadByIds(ids: string[]): Promise<ProductView[]> {
    if (!ids.length) return [];
    const lang = currentLang();
    const products = await this.repo
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.translations', 'trans')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('category.translations', 'categoryT')
      .where('product.id IN (:...ids)', { ids })
      .getMany();

    const byId = new Map(products.map((p) => [p.id, toProductView(p, lang)]));
    return ids.map((id) => byId.get(id)).filter((p): p is ProductView => !!p);
  }

  // ---------------------------------------------------------------------
  // Query building blocks
  // ---------------------------------------------------------------------

  private baseQuery(
    query: ProductQueryDto,
    scope: CatalogScope,
  ): SelectQueryBuilder<Product> {
    const qb = this.repo.createQueryBuilder('product');

    if (!scope.includeInactive) qb.andWhere('product.isActive = true');
    if (scope.excludeId)
      qb.andWhere('product.id != :excludeId', { excludeId: scope.excludeId });
    if (scope.stock === StockFilter.OUT) qb.andWhere('product.stock <= 0');
    if (scope.stock === StockFilter.LOW)
      qb.andWhere('product.stock <= :low', { low: LOW_STOCK });
    if (query.offers) qb.andWhere(HAS_DISCOUNT);

    const categoryIds = [
      ...(scope.categoryIds ?? []),
      ...(query.categoryId ? [query.categoryId] : []),
    ];
    if (categoryIds.length) {
      qb.andWhere(
        `(product.categoryId IN (:...categoryIds) OR product.categoryId IN (
          SELECT "child"."id" FROM "categories" "child" WHERE "child"."parentId" IN (:...categoryIds)))`,
        { categoryIds },
      );
    }

    // Every word must appear somewhere in the product's search text, in any order.
    const search = parseSearch(query.searchTerm);
    if (search) {
      qb.andWhere(
        matchesAllSql(normalizedSql(this.searchTextSql(qb))),
        searchParams(search),
      );
    }
    return qb;
  }

  /** What a product can be found by: names, sizes, brands, summaries, code and category. */
  private searchTextSql(qb: SelectQueryBuilder<Product>): string {
    const parts = [
      qb
        .subQuery()
        .select(
          `string_agg(concat_ws(' ', "st"."name", "st"."size", "st"."brand", "st"."summary"), ' ')`,
        )
        .from(ProductTranslation, 'st')
        .where('st.product = product.id'),
      qb
        .subQuery()
        .select(`string_agg("sct"."name", ' ')`)
        .from(CategoryTranslation, 'sct')
        .where('sct.category = product.categoryId'),
    ];
    return `concat_ws(' ', "product"."slug", "product"."sku", ${parts.map((sub) => `(${sub.getQuery()})`).join(', ')})`;
  }

  /** Best match first while searching (unless another order was picked), newest otherwise. */
  private resolveSort(query: ProductQueryDto): ProductSortOrder {
    const searching = !!parseSearch(query.searchTerm);
    if (!query.sortBy || query.sortBy === ProductSortOrder.RELEVANCE) {
      return searching ? ProductSortOrder.RELEVANCE : ProductSortOrder.NEWEST;
    }
    return query.sortBy;
  }

  /** Shoppers see what they can buy first; the admin sees the plain order. */
  private applySort(
    qb: SelectQueryBuilder<Product>,
    sortBy: ProductSortOrder,
    forAdmin: boolean,
  ): SelectQueryBuilder<Product> {
    qb.addSelect(EFFECTIVE_PRICE, 'effective_price')
      .addSelect(SAVING, 'saving')
      .addSelect(
        'CASE WHEN "product"."stock" > 0 THEN 0 ELSE 1 END',
        'sold_out',
      )
      .addSelect('product.createdAt', 'created_at');

    if (!forAdmin) qb.addOrderBy('sold_out', 'ASC');

    switch (sortBy) {
      case ProductSortOrder.RELEVANCE:
        qb.addSelect(
          bestRankSql(qb, '"rt"."name"', (sub) =>
            sub.from(ProductTranslation, 'rt').where('rt.product = product.id'),
          ),
          'relevance',
        ).addOrderBy('relevance', 'ASC');
        break;
      case ProductSortOrder.PRICE_ASC:
        qb.addOrderBy('effective_price', 'ASC');
        break;
      case ProductSortOrder.PRICE_DESC:
        qb.addOrderBy('effective_price', 'DESC');
        break;
      case ProductSortOrder.DISCOUNT:
        qb.addOrderBy('saving', 'DESC');
        break;
      case ProductSortOrder.NEWEST:
        break;
    }
    // The id settles ties, so pages never repeat or skip a product.
    return qb.addOrderBy('created_at', 'DESC').addOrderBy('product.id', 'ASC');
  }
}
