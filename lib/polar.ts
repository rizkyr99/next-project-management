import { createPolar, webhooks } from '@polar-sh/sdk/2026-10';
import type { PaidPlanName, PlanName } from './plans';

const environment = process.env.POLAR_SERVER === 'sandbox' ? 'sandbox' : 'production';

export const polar = createPolar({
  accessToken: process.env.POLAR_ACCESS_TOKEN ?? '',
  environment,
});

export { webhooks as polarWebhooks };

/**
 * Each plan's Polar product. Paid plans are flat monthly per-workspace
 * subscriptions with multi-currency pricing (USD + IDR) configured in Polar.
 */
export const PLANS = {
  free: { productId: null },
  pro: { productId: process.env.POLAR_PRO_PRODUCT_ID ?? '' },
  studio: { productId: process.env.POLAR_STUDIO_PRODUCT_ID ?? '' },
} as const;

export type { PaidPlanName, PlanName };

export function getProductIdForPlan(plan: PaidPlanName): string {
  if (plan === 'studio') return (process.env.POLAR_STUDIO_PRODUCT_ID ?? PLANS.studio.productId).trim();
  return (process.env.POLAR_PRO_PRODUCT_ID ?? PLANS.pro.productId).trim();
}

/**
 * Maps a Polar product ID back to a Tide plan. Optional legacy product IDs
 * keep earlier subscribers on their tier if product IDs ever change.
 */
export function getPlanFromProductId(productId: string): PlanName {
  if (!productId) return 'free';
  const studioId = getProductIdForPlan('studio');
  if (studioId && productId === studioId) return 'studio';
  const proId = getProductIdForPlan('pro');
  if (proId && productId === proId) return 'pro';

  const legacyStudio = (process.env.POLAR_STUDIO_LEGACY_PRODUCT_IDS ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  if (legacyStudio.includes(productId)) return 'studio';

  const legacyPro = (process.env.POLAR_PRO_LEGACY_PRODUCT_IDS ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  if (legacyPro.includes(productId)) return 'pro';

  return 'free';
}
