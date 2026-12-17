import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/decorators/public.decorator';
import { AdminOrdersService } from './admin-orders.service';
import {
  AdminOrdersQueryDto,
  OrderLinkDto,
  OrderLookupDto,
  PlaceOrderDto,
  UpdateOrderStatusDto,
} from './dto/order.dto';
import { OrdersService } from './orders.service';

const MINUTE = 60_000;

/**
 * Tokens travel in POST bodies, never in URLs, so they stay out of access
 * logs. Per-IP limits are loose on purpose (mobile carriers share IPs); the
 * per-phone limit in the service is the real guard.
 */
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly adminOrders: AdminOrdersService,
  ) {}

  // --- Customers ---

  @Public()
  @Throttle({ default: { limit: 20, ttl: 10 * MINUTE } })
  @Post()
  place(@Body() dto: PlaceOrderDto) {
    return this.orders.place(dto);
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: MINUTE } })
  @Post('track')
  @HttpCode(HttpStatus.OK)
  track(@Body() dto: OrderLinkDto) {
    return this.orders.track(dto);
  }

  /** Guessable inputs, so few attempts. */
  @Public()
  @Throttle({ default: { limit: 10, ttl: 15 * MINUTE } })
  @Post('lookup')
  @HttpCode(HttpStatus.OK)
  lookup(@Body() dto: OrderLookupDto) {
    return this.orders.lookup(dto);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: MINUTE } })
  @Post('cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@Body() dto: OrderLinkDto) {
    return this.orders.cancel(dto);
  }

  // --- Branch ---

  @Get('admin/all')
  list(@Query() query: AdminOrdersQueryDto) {
    return this.adminOrders.list(query);
  }

  /** Polled by every open dashboard tab. */
  @Throttle({ default: { limit: 600, ttl: MINUTE } })
  @Get('admin/pulse')
  pulse() {
    return this.adminOrders.pulse();
  }

  @Get('admin/:id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminOrders.findOne(id);
  }

  @Patch('admin/:id/status')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.adminOrders.updateStatus(id, dto);
  }
}
