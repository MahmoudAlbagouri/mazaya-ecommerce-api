import { Injectable } from '@nestjs/common';
import { Banner } from '../banners/entities/banner.entity';
import { BannersService } from '../banners/banners.service';
import {
  CategoriesService,
  CategoryCard,
} from '../categories/categories.service';
import { ProductSortOrder } from '../products/dto/product-query.dto';
import { ProductView } from '../products/product-view';
import { ProductCatalogService } from '../products/product-catalog.service';

const PER_ROW = 12;

export interface HomePage {
  banners: Banner[];
  /** Everything discounted right now. */
  offers: ProductView[];
  /** One row of products per category picked for the home page. */
  rows: { category: CategoryCard; products: ProductView[] }[];
}

/**
 * The home page builds itself from the catalog: discounts become the offers
 * row and every category marked "show on home" gets a row. Nothing to arrange.
 */
@Injectable()
export class HomeService {
  constructor(
    private readonly banners: BannersService,
    private readonly categories: CategoriesService,
    private readonly catalog: ProductCatalogService,
  ) {}

  async page(): Promise<HomePage> {
    const [banners, offers, homeCategories] = await Promise.all([
      this.banners.findAll(true),
      this.catalog.list({
        page: 1,
        limit: PER_ROW,
        offers: true,
        sortBy: ProductSortOrder.DISCOUNT,
      }),
      this.categories.findForHome(),
    ]);

    const rows = await Promise.all(
      homeCategories.map(async ({ card, categoryIds }) => ({
        category: card,
        products: (
          await this.catalog.list({ page: 1, limit: PER_ROW }, { categoryIds })
        ).data,
      })),
    );

    return {
      banners,
      offers: offers.data,
      rows: rows.filter((row) => row.products.length),
    };
  }
}
