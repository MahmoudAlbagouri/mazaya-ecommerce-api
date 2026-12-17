import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/decorators/public.decorator';
import { CartService } from './cart.service';
import { QuoteCartDto } from './dto/cart.dto';

@Public()
@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  /** The limit is generous because mobile carriers put many shoppers behind one IP. */
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  @Post('quote')
  @HttpCode(HttpStatus.OK)
  quote(@Body() dto: QuoteCartDto) {
    return this.cart.quote(dto);
  }
}
