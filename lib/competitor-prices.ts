/**
 * What other tools charge, for the Compare table and the cost calculator.
 * USD per month on yearly billing, for each tool's lowest paid plan. Checked
 * on 2026-12-30 against linear.app/pricing, asana.com/pricing,
 * clickup.com/pricing, monday.com/pricing and basecamp.com/pricing.
 * When you check them again, update PRICES_CHECKED too.
 */
export const PRICES_CHECKED = { en: 'December 2026', id: 'Desember 2026' };

/** Per person, per month. */
export const PER_SEAT_USD = { clickup: 9, monday: 9, linear: 10, asana: 10.99 };

/** Basecamp sells packages capped by people (clients count) and projects. */
export const BASECAMP_USD = { lowest: 29, tenPeople: 79, unlimited: 199 };

/** Rupiah per US dollar, rounded; the market rate was about 18,480 on 2026-12-30. */
const IDR_PER_USD = 18_500;

/** A USD price in rupiah, to the nearest Rp 1,000. */
export const toIdr = (usdAmount: number) => Math.round((usdAmount * IDR_PER_USD) / 1000) * 1000;

/** "$80" */
export const usd = (amount: number) => `$${Math.round(amount).toLocaleString('en-US')}`;

/** "Rp 185rb" or "Rp 1,48 jt" */
export function idrShort(usdAmount: number) {
  const idr = toIdr(usdAmount);
  return idr < 1_000_000
    ? `Rp ${idr / 1000}rb`
    : `Rp ${(idr / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} jt`;
}
