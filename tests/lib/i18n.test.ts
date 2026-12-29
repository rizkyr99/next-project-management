import { describe, expect, it } from 'vitest';
import { HELP_ARTICLES_BY_LOCALE } from '@/features/help/articles';
import { formatPlanPrice, parseLocale } from '@/lib/i18n/locale';
import { MARKETING_COPY } from '@/lib/i18n/marketing';
import { PLAN_DETAILS } from '@/lib/plans';

describe('i18n locale helpers', () => {
  it('parses valid locales and defaults to en', () => {
    expect(parseLocale('en')).toBe('en');
    expect(parseLocale('id')).toBe('id');
    expect(parseLocale('fr')).toBe('en');
    expect(parseLocale(null)).toBe('en');
    expect(parseLocale(undefined)).toBe('en');
  });

  it('formats plan prices in USD for en and IDR for id', () => {
    expect(formatPlanPrice(PLAN_DETAILS.free, 'en')).toBe('$0');
    expect(formatPlanPrice(PLAN_DETAILS.pro, 'en')).toBe('$9');
    expect(formatPlanPrice(PLAN_DETAILS.studio, 'en')).toBe('$19');
    expect(formatPlanPrice(PLAN_DETAILS.free, 'id')).toBe('Rp 0');
    expect(formatPlanPrice(PLAN_DETAILS.pro, 'id')).toBe('Rp 99.000');
    expect(formatPlanPrice(PLAN_DETAILS.studio, 'id')).toBe('Rp 249.000');
  });

  it('keeps en and id marketing dictionaries structurally aligned', () => {
    const { en, id } = MARKETING_COPY;
    expect(id.home.moments).toHaveLength(en.home.moments.length);
    expect(id.home.features).toHaveLength(en.home.features.length);
    expect(id.home.faq).toHaveLength(en.home.faq.length);
    expect(id.featuresPage.views).toHaveLength(en.featuresPage.views.length);
    expect(id.featuresPage.clientFeatures).toHaveLength(en.featuresPage.clientFeatures.length);
    expect(id.featuresPage.teamFeatures).toHaveLength(en.featuresPage.teamFeatures.length);
    expect(id.mcpPage.examples).toHaveLength(en.mcpPage.examples.length);
    expect(id.mcpPage.tools).toHaveLength(en.mcpPage.tools.length);
    expect(id.mcpPage.securityPoints).toHaveLength(en.mcpPage.securityPoints.length);
    expect(id.comparePage.rows).toHaveLength(en.comparePage.rows.length);
    expect(id.comparePage.tradeoffs).toHaveLength(en.comparePage.tradeoffs.length);
    expect(id.changelogPage.releases).toHaveLength(en.changelogPage.releases.length);
    expect(HELP_ARTICLES_BY_LOCALE.id.map((a) => a.slug)).toEqual(HELP_ARTICLES_BY_LOCALE.en.map((a) => a.slug));
  });
});
