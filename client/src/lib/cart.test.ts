import { describe, expect, it } from 'vitest';
import { addItem, clampQty, mergeCarts } from './cart';

describe('cart helpers', () => {
  it('adds, increments and never exceeds stock or 99', () => {
    let c = addItem([], 'a', 2, 5);
    expect(c).toEqual([{ productId: 'a', quantity: 2 }]);
    c = addItem(c, 'a', 10, 5);
    expect(c[0].quantity).toBe(5);
    expect(clampQty(500)).toBe(99);
    expect(clampQty(0)).toBe(1);
  });
  it('merges a local and a saved cart without double counting', () => {
    const m = mergeCarts([{ productId: 'a', quantity: 2 }, { productId: 'b', quantity: 1 }], [{ productId: 'a', quantity: 3 }]);
    expect(m.find((i) => i.productId === 'a')?.quantity).toBe(3);
    expect(m).toHaveLength(2);
  });
});
