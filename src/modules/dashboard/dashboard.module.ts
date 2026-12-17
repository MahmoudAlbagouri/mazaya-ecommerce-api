import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module';
import { ProductsModule } from '../products/products.module';
import { DashboardController } from './dashboard.controller';

@Module({
  imports: [OrdersModule, ProductsModule],
  controllers: [DashboardController],
})
export class DashboardModule {}
