import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import {
  AdminProductQueryDto,
  ProductQueryDto,
  ProductSearchQueryDto,
} from './dto/product-query.dto';
import {
  CreateProductDto,
  QuickEditProductDto,
  UpdateProductDto,
} from './dto/product.dto';
import { ProductCatalogService } from './product-catalog.service';
import { ProductSearchService } from './product-search.service';
import { ProductsService } from './products.service';

@Controller('products')
export class ProductsController {
  constructor(
    private readonly products: ProductsService,
    private readonly catalog: ProductCatalogService,
    private readonly search: ProductSearchService,
  ) {}

  // --- Storefront (static routes first) ---

  @Public()
  @Get()
  findAll(@Query() query: ProductQueryDto) {
    return this.catalog.list(query);
  }

  /** Header search panel: products and categories in one call. */
  @Public()
  @Get('suggest')
  suggest(@Query() query: ProductSearchQueryDto) {
    return this.search.suggest(query.q);
  }

  @Public()
  @Get('sitemap')
  sitemap() {
    return this.products.sitemapEntries();
  }

  @Public()
  @Get('detail/:slug')
  findOneBySlug(@Param('slug') slug: string) {
    return this.products.findOneBySlug(slug);
  }

  @Public()
  @Get(':id/similar')
  findSimilar(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.findSimilar(id);
  }

  // --- Admin ---

  /** Same filters as the storefront, including hidden products. */
  @Get('admin/all')
  findAllForAdmin(@Query() query: AdminProductQueryDto) {
    return this.catalog.list(query, {
      includeInactive: true,
      stock: query.stock,
    });
  }

  @Post()
  create(@Body() dto: CreateProductDto) {
    return this.products.create(dto);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.findOneForAdmin(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.products.update(id, dto);
  }

  @Patch(':id/quick')
  quickEdit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: QuickEditProductDto,
  ) {
    return this.products.quickEdit(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.remove(id);
  }
}
