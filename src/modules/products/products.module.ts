import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category } from '../categories/entities/category.entity';
import { Product, ProductTranslation } from './entities/product.entity';
import { ProductCatalogService } from './product-catalog.service';
import { ProductSearchService } from './product-search.service';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [TypeOrmModule.forFeature([Product, ProductTranslation, Category])],
  controllers: [ProductsController],
  providers: [ProductsService, ProductCatalogService, ProductSearchService],
  exports: [ProductCatalogService],
})
export class ProductsModule {}
