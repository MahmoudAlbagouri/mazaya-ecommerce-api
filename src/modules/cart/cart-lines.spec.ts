import { brokenLimit, mergeLines, ORDER_LIMITS } from './cart-lines';

const line = (productId: string, quantity: number) => ({ productId, quantity });

describe('mergeLines', () => {
  it('adds up the same product and keeps the order', () => {
    expect(mergeLines([line('a', 1), line('b', 2), line('a', 3)])).toEqual([
      line('a', 4),
      line('b', 2),
    ]);
  });

  it('does not change its input', () => {
    const input = [line('a', 1), line('a', 1)];
    mergeLines(input);
    expect(input).toEqual([line('a', 1), line('a', 1)]);
  });
});

describe('brokenLimit', () => {
  it('accepts an order at the limits', () => {
    expect(brokenLimit([line('a', ORDER_LIMITS.perLine)])).toBeNull();
  });

  it('rejects too many of one product', () => {
    expect(brokenLimit([line('a', ORDER_LIMITS.perLine + 1)])).toBe('perLine');
  });

  it('rejects too many products', () => {
    const lines = Array.from({ length: ORDER_LIMITS.lines + 1 }, (_, i) =>
      line(`p${i}`, 1),
    );
    expect(brokenLimit(lines)).toBe('lines');
  });

  it('rejects too many pieces altogether', () => {
    const lines = Array.from({ length: 5 }, (_, i) => line(`p${i}`, 41));
    expect(brokenLimit(lines)).toBe('total');
  });
});
