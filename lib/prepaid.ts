import { isPaidPlan, PLAN_DETAILS, planRank, type PaidPlanName } from './plans';

/**
 * Prepaid plans: a workspace pays once, in rupiah, for 1 or 12 months of Pro
 * or Studio (QRIS and e-wallets can't renew on their own the way a card does).
 * The rules here are pure; lib/prepaid-payments.ts records the payments.
 */
export const PREPAID_MONTHS = [1, 12] as const;
export type PrepaidMonths = (typeof PREPAID_MONTHS)[number];

/** The plan stays on this many days after it ends, so a late payment interrupts nothing. */
export const PREPAID_GRACE_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole rupiah for a prepaid period. */
export function prepaidPriceIdr(plan: PaidPlanName, months: PrepaidMonths): number {
  return months === 12 ? PLAN_DETAILS[plan].priceYearlyIdr : PLAN_DETAILS[plan].priceMonthlyIdr;
}

export interface Prepaid {
  plan: PaidPlanName;
  /** When the time paid for ends, before the grace days. */
  endsAt: Date;
}

/** When a prepaid plan turns off: the end of its grace days. */
export function prepaidOffAt(endsAt: Date): Date {
  return new Date(endsAt.getTime() + PREPAID_GRACE_DAYS * DAY_MS);
}

/** The workspace's prepaid plan while it's on, grace days included; otherwise null. */
export function activePrepaid(plan: string | null, endsAt: Date | null, now = new Date()): Prepaid | null {
  if (!isPaidPlan(plan) || !endsAt) return null;
  return prepaidOffAt(endsAt) > now ? { plan, endsAt } : null;
}

const lastDayOf = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/**
 * Calendar months later, in UTC. A day the month doesn't have becomes its last
 * one (30 Jan → 28 Feb), and a month's last day stays the last day (28 Feb →
 * 31 Mar), so renewing through February never costs anyone days.
 */
export function addMonths(date: Date, months: number): Date {
  const day = date.getUTCDate();
  const wasLast = day === lastDayOf(date.getUTCFullYear(), date.getUTCMonth());
  const result = new Date(date);
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const last = lastDayOf(result.getUTCFullYear(), result.getUTCMonth());
  result.setUTCDate(wasLast ? last : Math.min(day, last));
  return result;
}

/**
 * The workspace's prepaid plan after paying for `months` of `plan`.
 *
 * - Same plan: added to the end of the current time, also within the grace
 *   days (those days were used, so they're part of the new period).
 * - Nothing on: starts now, or when a trial that's still running ends.
 * - The other plan: the workspace gets the higher of the two. Time on the
 *   lower one is turned into time on the higher by what a month of each costs,
 *   so nothing paid for is lost.
 */
export function extendPrepaid(
  current: { plan: string | null; endsAt: Date | null; trialEndsAt: Date | null },
  bought: { plan: PaidPlanName; months: PrepaidMonths },
  now = new Date(),
): Prepaid {
  const start = current.trialEndsAt && current.trialEndsAt > now ? current.trialEndsAt : now;
  const active = activePrepaid(current.plan, current.endsAt, now);
  if (active?.plan === bought.plan) return { plan: bought.plan, endsAt: addMonths(active.endsAt, bought.months) };
  // Nothing on, or only the grace days of the other plan: there's no time to carry over.
  if (!active || active.endsAt <= start) return { plan: bought.plan, endsAt: addMonths(start, bought.months) };

  const share = PLAN_DETAILS.pro.priceMonthlyIdr / PLAN_DETAILS.studio.priceMonthlyIdr;
  if (planRank(bought.plan) > planRank(active.plan)) {
    const unusedMs = active.endsAt.getTime() - start.getTime();
    return {
      plan: bought.plan,
      endsAt: new Date(addMonths(start, bought.months).getTime() + Math.round(unusedMs * share)),
    };
  }
  const boughtMs = addMonths(active.endsAt, bought.months).getTime() - active.endsAt.getTime();
  return { plan: active.plan, endsAt: new Date(active.endsAt.getTime() + Math.round(boughtMs * share)) };
}
