/** What a shopper asks for, before it is checked against the catalog. */
export interface RequestedLine {
  productId: string;
  quantity: number;
}

/**
 * An order takes stock without anyone having signed up or paid, so its size is
 * bounded. Mirrored in the storefront (`app/utils/cart.ts`).
 */
export const ORDER_LIMITS = {
  /** Different products in one order. */
  lines: 50,
  /** Pieces of one product. */
  perLine: 50,
  /** Pieces in the whole order. */
  total: 200,
  /** Orders of one mobile number that were not collected yet. */
  openPerPhone: 3,
  /** Days the private order link keeps working. */
  linkDays: 90,
} as const;

/** Adds up identical products, keeping first-seen order. */
export function mergeLines(items: RequestedLine[]): RequestedLine[] {
  const merged = new Map<string, RequestedLine>();
  for (const { productId, quantity } of items) {
    const existing = merged.get(productId);
    if (existing) existing.quantity += quantity;
    else merged.set(productId, { productId, quantity });
  }
  return [...merged.values()];
}

/** The limit an order breaks, if any (lines must already be merged). */
export function brokenLimit(
  lines: RequestedLine[],
): 'lines' | 'perLine' | 'total' | null {
  if (lines.length > ORDER_LIMITS.lines) return 'lines';
  if (lines.some((l) => l.quantity > ORDER_LIMITS.perLine)) return 'perLine';
  const total = lines.reduce((sum, l) => sum + l.quantity, 0);
  return total > ORDER_LIMITS.total ? 'total' : null;
}
