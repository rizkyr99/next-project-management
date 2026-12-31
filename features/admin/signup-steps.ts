/**
 * How far new customers get, worked out from what Tide already stores (no
 * tracking). Pure: features/admin/signups.ts reads the rows.
 */
export const SIGNUP_PERIODS = [7, 30, 90] as const;
export type SignupPeriod = (typeof SIGNUP_PERIODS)[number];

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export const SIGNUP_STEPS = [
  { key: 'createdWorkspace', label: 'Created a workspace', short: 'Workspace' },
  { key: 'createdProject', label: 'Created their own project', short: 'Project' },
  { key: 'addedTask', label: 'Added a task', short: 'Task' },
  { key: 'invitedTeammate', label: 'Invited a teammate', short: 'Teammate' },
  { key: 'invitedClient', label: 'Invited a client', short: 'Client' },
  { key: 'activeAfterWeek', label: 'Active after a week', short: 'After a week' },
] as const;

export type SignupStep = (typeof SIGNUP_STEPS)[number]['key'];

export type SignupProgress = Record<SignupStep, boolean> & { signedUpAt: Date };

/** "Active after a week" means nothing yet for someone who joined this week. */
export function tooEarly(step: SignupStep, signedUpAt: Date, now = new Date()): boolean {
  return step === 'activeAfterWeek' && now.getTime() - signedUpAt.getTime() < WEEK_MS;
}

export interface FunnelStep {
  key: SignupStep;
  label: string;
  reached: number;
  /** Who the share is of: everyone, or for the last step those who joined over a week ago. */
  outOf: number;
  /** 0–100; null when there's nobody to count yet. */
  percent: number | null;
}

/** How many reached each step. Steps are counted on their own: a client can be invited before a teammate. */
export function signupFunnel(rows: SignupProgress[], now = new Date()): FunnelStep[] {
  return SIGNUP_STEPS.map(({ key, label }) => {
    const counted = rows.filter((r) => !tooEarly(key, r.signedUpAt, now));
    const reached = counted.filter((r) => r[key]).length;
    return {
      key,
      label,
      reached,
      outOf: counted.length,
      percent: counted.length ? Math.round((reached / counted.length) * 100) : null,
    };
  });
}
