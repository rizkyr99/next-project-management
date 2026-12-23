import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('@polar-sh/sdk/2026-10', () => ({
  createPolar: vi.fn(() => ({})),
  webhooks: {},
}));

import { getPlanFromProductId, PLANS } from '@/lib/polar';

afterEach(() => vi.unstubAllEnvs());

describe('PLANS', () => {
  it('has Free (no product), Pro and Studio', () => {
    expect(Object.keys(PLANS)).toEqual(['free', 'pro', 'studio']);
    expect(PLANS.free.productId).toBeNull();
  });
});

describe('getPlanFromProductId', () => {
  it('maps current Pro and Studio product IDs', () => {
    vi.stubEnv('POLAR_PRO_PRODUCT_ID', 'prod_pro_1');
    vi.stubEnv('POLAR_STUDIO_PRODUCT_ID', 'prod_studio_1');
    expect(getPlanFromProductId('prod_pro_1')).toBe('pro');
    expect(getPlanFromProductId('prod_studio_1')).toBe('studio');
  });

  it('keeps legacy product IDs on their tier', () => {
    vi.stubEnv('POLAR_PRO_LEGACY_PRODUCT_IDS', ' prod_old_pro1 , prod_old_pro2 ');
    vi.stubEnv('POLAR_STUDIO_LEGACY_PRODUCT_IDS', 'prod_old_studio');
    expect(getPlanFromProductId('prod_old_pro1')).toBe('pro');
    expect(getPlanFromProductId('prod_old_pro2')).toBe('pro');
    expect(getPlanFromProductId('prod_old_studio')).toBe('studio');
    expect(getPlanFromProductId('prod_other')).toBe('free');
  });

  it('returns free for unknown and empty product IDs', () => {
    expect(getPlanFromProductId('prod_unknown_123')).toBe('free');
    expect(getPlanFromProductId('')).toBe('free');
  });
});
