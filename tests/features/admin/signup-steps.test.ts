import { describe, expect, it } from 'vitest';
import { signupFunnel, tooEarly, type SignupProgress } from '@/features/admin/signup-steps';

const NOW = new Date('2027-01-20T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
const person = (days: number, done: Partial<SignupProgress> = {}): SignupProgress => ({
  signedUpAt: daysAgo(days),
  createdWorkspace: false,
  createdProject: false,
  addedTask: false,
  invitedTeammate: false,
  invitedClient: false,
  activeAfterWeek: false,
  ...done,
});
const step = (rows: SignupProgress[], key: string) => signupFunnel(rows, NOW).find((s) => s.key === key);

describe('signup funnel', () => {
  it('counts each step on its own, as a share of everyone', () => {
    const rows = [
      person(2),
      person(3, { createdWorkspace: true, invitedClient: true }),
      person(10, { createdWorkspace: true, createdProject: true }),
    ];
    expect(step(rows, 'createdWorkspace')).toMatchObject({ reached: 2, outOf: 3, percent: 67 });
    expect(step(rows, 'createdProject')).toMatchObject({ reached: 1, outOf: 3, percent: 33 });
    expect(step(rows, 'invitedTeammate')).toMatchObject({ reached: 0, outOf: 3, percent: 0 });
    expect(step(rows, 'invitedClient')).toMatchObject({ reached: 1, outOf: 3, percent: 33 });
  });

  it('judges the first week only for people who have had one', () => {
    const rows = [person(2), person(8), person(9, { activeAfterWeek: true })];
    expect(step(rows, 'activeAfterWeek')).toMatchObject({ reached: 1, outOf: 2, percent: 50 });
    expect(step([person(2)], 'activeAfterWeek')).toMatchObject({ reached: 0, outOf: 0, percent: null });
    expect(tooEarly('activeAfterWeek', daysAgo(6.9), NOW)).toBe(true);
    expect(tooEarly('activeAfterWeek', daysAgo(7), NOW)).toBe(false);
    expect(tooEarly('addedTask', daysAgo(0), NOW)).toBe(false);
  });

  it('has no shares without signups', () => {
    expect(signupFunnel([], NOW).every((s) => s.percent === null && s.outOf === 0)).toBe(true);
  });
});
