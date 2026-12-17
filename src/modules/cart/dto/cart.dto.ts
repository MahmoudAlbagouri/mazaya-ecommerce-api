import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { ORDER_LIMITS } from '../cart-lines';

export class CartLineDto {
  @IsUUID('4', { message: i18nValidationMessage('cart.INVALID_PRODUCT') })
  productId: string;

  @IsInt({ message: i18nValidationMessage('cart.QUANTITY_INVALID') })
  @Min(1, { message: i18nValidationMessage('cart.QUANTITY_INVALID') })
  @Max(ORDER_LIMITS.perLine, {
    message: i18nValidationMessage('cart.QUANTITY_MAX', {
      max: ORDER_LIMITS.perLine,
    }),
  })
  quantity: number;
}

/** A cart lives in the visitor's browser; only ids and quantities travel. */
export class QuoteCartDto {
  @IsArray()
  @ArrayMaxSize(ORDER_LIMITS.lines)
  @ValidateNested({ each: true })
  @Type(() => CartLineDto)
  items: CartLineDto[];
}
