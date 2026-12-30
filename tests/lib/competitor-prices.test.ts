import { describe, expect, it } from 'vitest';
import { idrShort, toIdr, usd } from '@/lib/competitor-prices';

describe('competitor prices', () => {
  it('writes whole dollars', () => {
    expect(usd(10.99)).toBe('$11');
    expect(usd(8 * 10.99)).toBe('$88');
    expect(usd(1200)).toBe('$1,200');
  });

  it('converts to rupiah, short enough for the table', () => {
    expect(toIdr(9)).toBe(167_000);
    expect(idrShort(10)).toBe('Rp 185rb');
    expect(idrShort(80)).toBe('Rp 1,48 jt');
  });
});
