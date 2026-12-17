import { Controller, Get } from '@nestjs/common';
import { AdminOrdersService } from '../orders/admin-orders.service';
import {
  ProductSortOrder,
  StockFilter,
} from '../products/dto/product-query.dto';
import { ProductCatalogService } from '../products/product-catalog.service';

const LOW_STOCK_ROWS = 8;

@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly orders: AdminOrdersService,
    private readonly catalog: ProductCatalogService,
  ) {}

  /** Everything the admin home screen needs in one request. */
  @Get('stats')
  async stats() {
    const [sales, pulse, lowStock, products] = await Promise.all([
      this.orders.stats(),
      this.orders.pulse(),
      this.catalog.list(
        { page: 1, limit: LOW_STOCK_ROWS, sortBy: ProductSortOrder.NEWEST },
        { stock: StockFilter.LOW },
      ),
      this.catalog.list({ page: 1, limit: 1 }, { includeInactive: true }),
    ]);
    return {
      ...sales,
      pulse,
      products: products.meta.totalItems,
      lowStock: { total: lowStock.meta.totalItems, items: lowStock.data },
    };
  }
}
