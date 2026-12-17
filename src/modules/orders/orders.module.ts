import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SettingsModule } from '../settings/settings.module';
import { AdminOrdersService } from './admin-orders.service';
import { OrderItem } from './entities/order-item.entity';
import { Order } from './entities/order.entity';
import { InventoryService } from './inventory.service';
import { OrderLinkService } from './order-link.service';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [TypeOrmModule.forFeature([Order, OrderItem]), SettingsModule],
  controllers: [OrdersController],
  providers: [
    OrdersService,
    AdminOrdersService,
    InventoryService,
    OrderLinkService,
  ],
  exports: [AdminOrdersService],
})
export class OrdersModule {}
