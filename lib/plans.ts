/**
 * Plans: what each costs, what it includes and its limits. The pricing page,
 * the landing page, billing settings and every server-side gate read from
 * here, so prices, limits and gates can't drift. Polar product IDs stay
 * server-side in lib/polar.ts.
 *
 * Paid plans are flat per workspace (no per-seat fee). Owners, admins and
 * members count toward a plan's team member cap; client guests never do.
 */
export type PlanName = 'free' | 'pro' | 'studio';
export type PaidPlanName = Exclude<PlanName, 'free'>;

export interface PlanDetails {
  name: string;
  /** Flat US dollars per workspace, per month. */
  priceMonthly: number;
  /** Localized IDR price per workspace, per month (configured in Polar). */
  priceMonthlyIdr: number;
  /** IDR for 12 months paid up front: the price of 10. */
  priceYearlyIdr: number;
  /** Team members (not guests) allowed; null means unlimited. */
  maxMembers: number | null;
  /** File storage per workspace (B3). */
  storageBytes: number;
  tagline: string;
}

const GB = 1024 ** 3;

export const PLAN_DETAILS: Record<PlanName, PlanDetails> = {
  free: {
    name: 'Free',
    priceMonthly: 0,
    priceMonthlyIdr: 0,
    priceYearlyIdr: 0,
    maxMembers: 3,
    storageBytes: 1 * GB,
    tagline: 'For a small team getting organised',
  },
  pro: {
    name: 'Pro',
    priceMonthly: 9,
    priceMonthlyIdr: 99_000,
    priceYearlyIdr: 990_000,
    maxMembers: 8,
    storageBytes: 25 * GB,
    tagline: 'Flat monthly plan for small teams',
  },
  studio: {
    name: 'Studio',
    priceMonthly: 19,
    priceMonthlyIdr: 249_000,
    priceYearlyIdr: 2_490_000,
    maxMembers: null,
    storageBytes: 100 * GB,
    tagline: 'Flat monthly plan for client-facing studios',
  },
};

export const PLAN_ORDER: PlanName[] = ['free', 'pro', 'studio'];
export const PAID_PLANS: PaidPlanName[] = ['pro', 'studio'];

const PLAN_RANK: Record<PlanName, number> = { free: 0, pro: 1, studio: 2 };

export function isPaidPlan(plan: string | null | undefined): plan is PaidPlanName {
  return plan === 'pro' || plan === 'studio';
}

export function planRank(plan: PlanName): number {
  return PLAN_RANK[plan];
}

/** E2: a new workspace's Studio trial, no card. One per owner. */
export const TRIAL_DAYS = 14;
/** The "your trial ends soon" email goes out this many days before. */
export const TRIAL_REMINDER_DAYS = 3;

/** "14 days left", "1 day left", "Ends today". Whole days, rounding up. */
export function trialDaysLeftLabel(trialEndsAt: Date | string, now = new Date()): string {
  const days = Math.ceil((new Date(trialEndsAt).getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
  if (days <= 0) return 'Ends today';
  return days === 1 ? '1 day left' : `${days} days left`;
}

/** Features only some plans include. Everything not listed here is on every plan. */
export const PLAN_FEATURES = {
  calendar: { label: 'Calendar view, with drag to reschedule', plans: ['pro', 'studio'] },
  workspaceTimeline: { label: 'Workspace timeline: every project on one roadmap', plans: ['pro', 'studio'] },
  milestones: { label: 'Milestones: phases with dates and progress', plans: ['pro', 'studio'] },
  savedTemplates: { label: 'Your own project templates', plans: ['pro', 'studio'] },
  shareLinks: { label: 'Read-only share links', plans: ['pro', 'studio'] },
  clientGuests: { label: 'Client guests on chosen projects, free of charge', plans: ['studio'] },
  approvals: { label: 'Client approvals', plans: ['studio'] },
  workload: { label: 'Workload: who’s busy, week by week', plans: ['studio'] },
} as const satisfies Record<string, { label: string; plans: readonly PlanName[] }>;

export type PlanFeature = keyof typeof PLAN_FEATURES;

export function planAllows(plan: PlanName, feature: PlanFeature): boolean {
  return (PLAN_FEATURES[feature].plans as readonly PlanName[]).includes(plan);
}

/** Lowest paid tier that includes a feature (or more seats than `currentPlan`). */
export function requiredPlanFor(reason: UpgradeReason, currentPlan: PlanName = 'free'): PaidPlanName {
  if (reason === 'members') {
    return currentPlan === 'pro' ? 'studio' : 'pro';
  }
  const plans = PLAN_FEATURES[reason].plans as readonly PlanName[];
  return plans.includes('pro') ? 'pro' : 'studio';
}

const UPGRADE_HINT = 'The workspace owner can upgrade in Settings, under Billing.';

/** What to tell someone a gate stopped. */
export const PLAN_GATE_MESSAGES: Record<PlanFeature, string> = {
  calendar: `The calendar view is part of Pro. ${UPGRADE_HINT}`,
  workspaceTimeline: `The workspace timeline is part of Pro. ${UPGRADE_HINT}`,
  milestones: `Milestones are part of Pro. ${UPGRADE_HINT}`,
  savedTemplates: `Saving your own templates is part of Pro; the built-in ones are free. ${UPGRADE_HINT}`,
  shareLinks: `Share links are part of Pro. ${UPGRADE_HINT}`,
  clientGuests: `Inviting clients is part of Studio. ${UPGRADE_HINT}`,
  approvals: `Client approvals are part of Studio. ${UPGRADE_HINT}`,
  workload: `The workload view is part of Studio. ${UPGRADE_HINT}`,
};

export function memberLimitMessage(max: number, plan: PlanName = 'free') {
  return `${PLAN_DETAILS[plan].name} workspaces have up to ${max} team members (clients don’t count). ${UPGRADE_HINT}`;
}

/** What an upgrade prompt is about: a gated feature, or the team member limit. */
export type UpgradeReason = PlanFeature | 'members';

/**
 * Which gate a server error came from, so the browser can offer the upgrade
 * instead of a bare message (E3). Null for any other error.
 */
export function upgradeReasonFor(message: string | undefined | null): UpgradeReason | null {
  if (!message) return null;
  const feature = (Object.keys(PLAN_GATE_MESSAGES) as PlanFeature[]).find((f) => PLAN_GATE_MESSAGES[f] === message);
  if (feature) return feature;
  return /^(Free|Pro) workspaces have up to /.test(message) ? 'members' : null;
}

/** The upgrade prompt's title for each reason. */
export const UPGRADE_TITLES: Record<UpgradeReason, string> = {
  calendar: 'Plan by date with the calendar in Pro',
  workspaceTimeline: 'See every project on one timeline with Pro',
  milestones: 'Plan in phases with milestones in Pro',
  savedTemplates: 'Save your own templates with Pro',
  shareLinks: 'Share read-only links with Pro',
  clientGuests: 'Invite clients with Studio',
  approvals: 'Ask clients for approval with Studio',
  workload: 'See who’s busy before you assign, with Studio',
  members: 'Grow your team',
};

/** "Up to 3 team members" / "Unlimited team members". */
export function memberLimitLabel(max: number | null) {
  return max === null ? 'Unlimited team members' : `Up to ${max} team members`;
}

/** "1 GB of files per workspace". */
export function storageLimitLabel(bytes: number) {
  return `${formatBytes(bytes)} of files per workspace`;
}

/** "820 KB", "4.2 MB", "1 GB". Binary units, as file managers show them. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const rounded = value >= 10 || Number.isInteger(value) ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded} ${units[unit]}`;
}
