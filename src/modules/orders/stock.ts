import type { Product } from '../products/entities/product.entity';

export interface StockLine {
  product: Pick<Product, 'id' | 'stock'>;
  quantity: number;
}

/** First line that asks for more than what is left. */
export function findShortage<T extends StockLine>(
  lines: T[],
): { line: T; available: number } | null {
  for (const line of lines) {
    const available = Math.max(0, line.product.stock);
    if (line.quantity > available) return { line, available };
  }
  return null;
}
