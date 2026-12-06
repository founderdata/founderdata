import { describe, expect, it } from 'vitest';
import { inRememberedOrder } from '../src/dashboard/lib/productOrder';

describe('inRememberedOrder', () => {
  const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  it('keeps the first order when nothing is remembered', () => {
    expect(inRememberedOrder(rows, []).map((r) => r.id)).toEqual(['a', 'b', 'c', 'd']);
  });
  it('follows the remembered order, and a new product keeps its place after the known ones', () => {
    expect(inRememberedOrder(rows, ['c', 'a', 'b']).map((r) => r.id)).toEqual(['c', 'a', 'b', 'd']);
  });
  it('ignores remembered ids that are gone', () => {
    expect(inRememberedOrder(rows, ['x', 'd', 'a']).map((r) => r.id)).toEqual(['d', 'a', 'b', 'c']);
  });
});
