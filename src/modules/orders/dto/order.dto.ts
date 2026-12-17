import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import {
  IsSaudiMobile,
  toLatinDigits,
} from '../../../common/decorators/validators.decorator';
import { PaginationDto } from '../../../common/dto/pagination.dto';
import { ORDER_LIMITS } from '../../cart/cart-lines';
import { CartLineDto } from '../../cart/dto/cart.dto';
import { OrderStatus } from '../entities/order.entity';

/** Everything an order needs: what, and a number to call. */
export class PlaceOrderDto {
  @IsSaudiMobile()
  phone: string;

  @IsArray()
  @ArrayMinSize(1, { message: i18nValidationMessage('order.CART_EMPTY') })
  @ArrayMaxSize(ORDER_LIMITS.lines)
  @ValidateNested({ each: true })
  @Type(() => CartLineDto)
  items: CartLineDto[];

  /** Same key on a retry = same order (never a second one). */
  @IsOptional()
  @IsUUID()
  idempotencyKey?: string;

  /** Invisible to people; anything in it means a bot filled the form. */
  @IsOptional()
  @IsString()
  @MaxLength(0)
  contactNote?: string;
}

/** The private link a customer gets when ordering. */
export class OrderLinkDto {
  @IsUUID()
  orderId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  token: string;
}

/** For customers who lost their link. */
export class OrderLookupDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? toLatinDigits(value).replace(/[^\d]/g, '')
      : value,
  )
  @Matches(/^\d{6,12}$/, {
    message: i18nValidationMessage('order.NUMBER_INVALID'),
  })
  number: string;

  @IsSaudiMobile()
  phone: string;
}

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status: OrderStatus;
}

export class AdminOrdersQueryDto extends PaginationDto {
  /** A status, or `open` for everything not collected or cancelled yet. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value || undefined)
  @IsIn([...Object.values(OrderStatus), 'open'])
  status?: OrderStatus | 'open';

  /** Part of the order number or of the mobile number. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? toLatinDigits(value).replace(/\D/g, '') || undefined
      : value,
  )
  @IsString()
  @MaxLength(20)
  search?: string;
}
