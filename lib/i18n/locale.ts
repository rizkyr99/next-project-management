import type { PlanDetails } from '@/lib/plans';

export type Locale = 'en' | 'id';

export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_STORAGE_KEY = 'tide-locale';
export const LOCALE_COOKIE_NAME = 'tide_locale';

export function parseLocale(value: string | null | undefined): Locale {
  return value === 'id' ? 'id' : 'en';
}

export const LOCALE_LABELS: Record<Locale, { short: string; name: string }> = {
  en: { short: 'EN', name: 'English' },
  id: { short: 'ID', name: 'Bahasa Indonesia' },
};

/** Formats a plan's monthly price in USD (en) or localized IDR (id). */
export function formatPlanPrice(plan: PlanDetails, locale: Locale): string {
  if (locale === 'id') {
    if (plan.priceMonthlyIdr === 0) return 'Rp 0';
    return `Rp ${plan.priceMonthlyIdr.toLocaleString('id-ID')}`;
  }
  return `$${plan.priceMonthly.toLocaleString('en-US')}`;
}
