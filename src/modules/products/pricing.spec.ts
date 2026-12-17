import { resolvePricing, round2 } from './pricing';

describe('resolvePricing', () => {
  it.each([
    [{ price: 39.99, discountPrice: 29.99 }, 39.99, 29.99],
    [{ price: 39.99, discountPrice: null }, 39.99, 39.99],
    [{ price: 39.99, discountPrice: 0 }, 39.99, 39.99],
    [{ price: 39.99, discountPrice: 39.99 }, 39.99, 39.99],
    [{ price: 39.99, discountPrice: 45 }, 39.99, 39.99],
    [{ price: 39.99, discountPrice: -5 }, 39.99, 39.99],
  ])('%j -> %d / %d', (product, unitPrice, effectivePrice) => {
    expect(resolvePricing(product)).toEqual({ unitPrice, effectivePrice });
  });
});

describe('round2', () => {
  it('keeps halalas exact', () => {
    expect(round2(12.99 * 3)).toBe(38.97);
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(1.005)).toBe(1.01);
  });
});
