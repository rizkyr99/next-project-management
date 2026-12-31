'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { createCheckoutSession, createPortalSession } from '@/features/billing/actions';
import {
  formatBytes,
  isPaidPlan,
  memberLimitLabel,
  PLAN_DETAILS,
  PLAN_FEATURES,
  type PaidPlanName,
  type PlanName,
} from '@/lib/plans';
import { prepaidOffAt } from '@/lib/prepaid';
import { AlertCircle, Check } from 'lucide-react';
import { unstable_rethrow } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

export interface WorkspaceBillingProps {
  workspaceSlug: string;
  /** What the workspace pays for or is comped on ('pro' | 'studio'); a trial is shown separately. */
  plan: PlanName;
  /** E2: ISO date the Studio trial ends, while on one. */
  trialEndsOn: string | null;
  /** Granted via an internal/admin plan override rather than Polar billing. */
  comped?: boolean;
  /** Optional ISO date when a time-limited complimentary plan ends. */
  compEndsOn?: string | null;
  /** ISO date the prepaid time ends, when the plan is prepaid rather than a card subscription. */
  prepaidUntil?: string | null;
  status: string | null;
  /** ISO date the paid period renews. */
  renewsOn: string | null;
  teamMembers: number;
  guests: number;
  hasBillingAccount: boolean;
  /** Only the owner can upgrade or manage billing. */
  isOwner: boolean;
}

const usd = (n: number) => `$${n.toLocaleString('en-US')}`;
const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

function planDescription(
  plan: PlanName,
  renewsOn: string | null,
  trialEndsOn: string | null,
  comped?: boolean,
  compEndsOn?: string | null,
  prepaidUntil?: string | null,
) {
  if (comped && isPaidPlan(plan)) {
    return compEndsOn ? `Complimentary access until ${longDate(compEndsOn)}.` : 'Complimentary access, with no billing.';
  }
  if (prepaidUntil && isPaidPlan(plan)) {
    const offOn = longDate(prepaidOffAt(new Date(prepaidUntil)).toISOString());
    return `Prepaid until ${longDate(prepaidUntil)}. It stays on until ${offOn}, then the workspace moves to Free; nothing is deleted.`;
  }
  if (isPaidPlan(plan)) return renewsOn ? `Renews on ${longDate(renewsOn)}.` : 'Billed monthly.';
  if (trialEndsOn) {
    return `Every Studio feature is on until ${longDate(trialEndsOn)}, no card needed. Then the workspace moves to Free; nothing is deleted.`;
  }
  return 'Free, with no billing.';
}

function featuresFor(target: PaidPlanName) {
  if (target === 'pro') {
    return Object.values(PLAN_FEATURES)
      .filter((f) => (f.plans as readonly PlanName[]).includes('pro'))
      .map((f) => f.label);
  }
  return [
    'Everything in Pro',
    ...Object.values(PLAN_FEATURES)
      .filter((f) => !(f.plans as readonly PlanName[]).includes('pro'))
      .map((f) => f.label),
  ];
}

/**
 * A workspace's plan in Settings → Billing. Paid plans are flat monthly
 * subscriptions per workspace via Polar; the owner upgrades through Polar
 * Checkout and manages payment in Polar's customer portal.
 */
export function WorkspaceBilling(props: Readonly<WorkspaceBillingProps>) {
  const {
    workspaceSlug,
    plan,
    trialEndsOn,
    comped = false,
    compEndsOn = null,
    prepaidUntil = null,
    status,
    renewsOn,
    teamMembers,
    guests,
    hasBillingAccount,
    isOwner,
  } = props;
  const [isPending, startTransition] = useTransition();
  const [pendingPlan, setPendingPlan] = useState<PaidPlanName | null>(null);
  const [confirmPlan, setConfirmPlan] = useState<PaidPlanName | null>(null);
  const currentDetails = PLAN_DETAILS[plan];
  const free = PLAN_DETAILS.free;
  const isBilledPlan = isPaidPlan(plan) && !comped && !prepaidUntil;

  const go = (action: () => Promise<{ error?: string } | undefined | void>, fallback: string, target?: PaidPlanName) =>
    startTransition(async () => {
      setPendingPlan(target ?? null);
      try {
        // Redirects to Polar (or refreshes billing tab on plan switch); returns { error } otherwise.
        const result = await action();
        if (result && 'error' in result && result.error) toast.error(result.error, { position: 'top-center' });
      } catch (error) {
        unstable_rethrow(error);
        toast.error(fallback, { position: 'top-center' });
      } finally {
        setPendingPlan(null);
        setConfirmPlan(null);
      }
    });

  const upgrade = (target: PaidPlanName) =>
    go(() => createCheckoutSession(workspaceSlug, target), 'Could not start checkout. Please try again.', target);
  const onUpgradeClick = (target: PaidPlanName) => {
    // Switching between paid tiers charges the saved card immediately, so confirm first.
    if (isBilledPlan) setConfirmPlan(target);
    else upgrade(target);
  };
  const manage = () => go(() => createPortalSession(workspaceSlug), 'Could not open the billing portal. Please try again.');

  // Card checkout waits until the prepaid time is over (createCheckoutSession refuses it).
  const upgradeTargets: PaidPlanName[] = prepaidUntil ? [] : plan === 'free' ? ['pro', 'studio'] : plan === 'pro' ? ['studio'] : [];

  return (
    <div className='space-y-6'>
      {status === 'past_due' && (
        <div
          role='alert'
          className='flex flex-wrap items-center gap-2 rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive'>
          <AlertCircle className='size-4 shrink-0' aria-hidden />
          <span className='flex-1'>
            The last payment failed. Update the payment method to keep {currentDetails.name}.
          </span>
          {isOwner && (
            <Button variant='destructive' size='sm' onClick={manage} disabled={isPending}>
              Update payment
            </Button>
          )}
        </div>
      )}

      <Card>
        <CardHeader>
          <div className='flex items-start justify-between gap-4'>
            <div>
              <CardTitle>Current plan</CardTitle>
              <CardDescription className='mt-1'>
                {planDescription(plan, renewsOn, trialEndsOn, comped, compEndsOn, prepaidUntil)}
              </CardDescription>
            </div>
            <Badge variant={isPaidPlan(plan) || trialEndsOn ? 'default' : 'secondary'}>
              {trialEndsOn ? 'Studio trial' : comped && isPaidPlan(plan) ? `${currentDetails.name} · Complimentary` : prepaidUntil ? `${currentDetails.name} · Prepaid` : currentDetails.name}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className='space-y-3 text-sm'>
          <div className='flex justify-between gap-4'>
            <span className='text-muted-foreground'>Team members</span>
            <span>
              {teamMembers}
              {!trialEndsOn && currentDetails.maxMembers !== null ? ` of ${currentDetails.maxMembers}` : ''}
            </span>
          </div>
          <div className='flex justify-between gap-4'>
            <span className='text-muted-foreground'>Client guests</span>
            <span>{guests === 0 ? 'None' : `${guests}, free`}</span>
          </div>
          {isBilledPlan && (
            <div className='flex justify-between gap-4'>
              <span className='text-muted-foreground'>Monthly cost</span>
              <span>{usd(currentDetails.priceMonthly)} / month (flat)</span>
            </div>
          )}
          {isBilledPlan && isOwner && hasBillingAccount && (
            <Button variant='outline' onClick={manage} disabled={isPending}>
              Manage billing
            </Button>
          )}
        </CardContent>
      </Card>

      {upgradeTargets.length > 0 && (
        <div className={upgradeTargets.length > 1 ? 'grid gap-4 md:grid-cols-2' : ''}>
          {upgradeTargets.map((target) => {
            const details = PLAN_DETAILS[target];
            const featured = target === 'studio';
            return (
              <Card key={target} className={featured ? 'border-primary/40' : undefined}>
                <CardHeader>
                  <div className='flex items-center justify-between gap-2'>
                    <CardTitle>{details.name}</CardTitle>
                    <span className='text-sm font-semibold'>
                      {usd(details.priceMonthly)}
                      <span className='font-normal text-muted-foreground'> / mo</span>
                    </span>
                  </div>
                  <CardDescription>
                    Flat per workspace, no per-seat fee. {details.tagline}.
                  </CardDescription>
                </CardHeader>
                <CardContent className='flex flex-col space-y-4'>
                  <ul aria-label={`What ${details.name} adds`} className='space-y-2 text-sm'>
                    <li className='flex gap-2'>
                      <Check className='mt-0.5 size-4 shrink-0 text-primary' aria-hidden />
                      {memberLimitLabel(details.maxMembers)}
                    </li>
                    {featuresFor(target).map((label) => (
                      <li key={label} className='flex gap-2'>
                        <Check className='mt-0.5 size-4 shrink-0 text-primary' aria-hidden />
                        {label}
                      </li>
                    ))}
                    <li className='flex gap-2'>
                      <Check className='mt-0.5 size-4 shrink-0 text-primary' aria-hidden />
                      {formatBytes(details.storageBytes)} of files, up from {formatBytes(free.storageBytes)}
                    </li>
                  </ul>
                  {isOwner ? (
                    <Button
                      variant={featured ? 'default' : 'outline'}
                      onClick={() => onUpgradeClick(target)}
                      disabled={isPending}>
                      {isPending && pendingPlan === target
                        ? isBilledPlan
                          ? 'Upgrading…'
                          : 'Opening checkout…'
                        : `Upgrade to ${details.name}`}
                    </Button>
                  ) : (
                    <p className='text-sm text-muted-foreground'>Only the workspace owner can upgrade.</p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={confirmPlan !== null} onOpenChange={(open) => !open && !isPending && setConfirmPlan(null)}>
        <DialogContent>
          {confirmPlan && (
            <>
              <DialogHeader>
                <DialogTitle>Upgrade to {PLAN_DETAILS[confirmPlan].name}?</DialogTitle>
                <DialogDescription>
                  Your workspace will switch from {currentDetails.name} ({usd(currentDetails.priceMonthly)}/month) to{' '}
                  {PLAN_DETAILS[confirmPlan].name} ({usd(PLAN_DETAILS[confirmPlan].priceMonthly)}/month flat). Polar
                  will immediately charge the prorated difference for the rest of this billing cycle to your saved
                  payment method.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant='outline' onClick={() => setConfirmPlan(null)} disabled={isPending}>
                  Cancel
                </Button>
                <Button onClick={() => upgrade(confirmPlan)} disabled={isPending}>
                  {isPending ? 'Upgrading…' : `Confirm upgrade to ${PLAN_DETAILS[confirmPlan].name}`}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
