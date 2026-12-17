import type { Product } from './entities/product.entity';

export interface UnitPricing {
  /** Price before discount. */
  unitPrice: number;
  /** What the customer actually pays per unit. */
  effectivePrice: number;
}

/**
 * Single source of truth for "how much does one unit cost", used by the cart
 * and by order creation so they can never disagree. A discount only counts
 * when it is positive and below the regular price.
 */
export function resolvePricing(
  product: Pick<Product, 'price' | 'discountPrice'>,
): UnitPricing {
  const unitPrice = round2(Number(product.price) || 0);
  const discount = Number(product.discountPrice ?? 0) || 0;
  const valid = discount > 0 && discount < unitPrice;
  return { unitPrice, effectivePrice: valid ? round2(discount) : unitPrice };
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
