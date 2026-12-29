'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { createCheckoutSession } from '@/features/billing/actions';
import {
  formatBytes,
  memberLimitLabel,
  PLAN_DETAILS,
  PLAN_FEATURES,
  planAllows,
  requiredPlanFor,
  upgradeReasonFor,
  UPGRADE_TITLES,
  type PaidPlanName,
  type PlanFeature,
  type PlanName,
  type UpgradeReason,
} from '@/lib/plans';
import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';
import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { createContext, useCallback, useContext, useMemo, useState, useTransition, type ReactNode } from 'react';
import { toast } from 'sonner';

/**
 * E3: upgrade moments. The workspace layout provides its plan; gated
 * controls ask `canUse()` and open the upgrade prompt instead of failing,
 * and a gate's error from the server opens it too (`showError`).
 */

interface WorkspacePlan {
  workspaceSlug: string;
  plan: PlanName;
  isOwner: boolean;
  teamMembers: number;
  /** E2: "12 days left" while on the Studio trial; null otherwise. Worked out on the server. */
  trialLabel: string | null;
}

interface UpgradeApi extends WorkspacePlan {
  canUse: (feature: PlanFeature) => boolean;
  openUpgrade: (reason: UpgradeReason) => void;
  /** Opens the upgrade prompt for a gate's message; shows any other error as a toast. */
  showError: (message: string) => void;
}

const UpgradeContext = createContext<UpgradeApi | null>(null);

/** Outside a workspace there's no plan to check: everything is allowed and errors are toasts. */
const fallback: UpgradeApi = {
  workspaceSlug: '',
  plan: 'studio',
  isOwner: false,
  teamMembers: 0,
  trialLabel: null,
  canUse: () => true,
  openUpgrade: () => {},
  showError: (message) => toast.error(message, { position: 'top-center' }),
};

export function useUpgrade(): UpgradeApi {
  return useContext(UpgradeContext) ?? fallback;
}

export function UpgradeProvider({ children, ...value }: Readonly<WorkspacePlan & { children: ReactNode }>) {
  const [reason, setReason] = useState<UpgradeReason | null>(null);
  const { workspaceSlug, plan, isOwner, teamMembers, trialLabel } = value;
  const openUpgrade = useCallback((r: UpgradeReason) => setReason(r), []);
  const api = useMemo<UpgradeApi>(
    () => ({
      workspaceSlug,
      plan,
      isOwner,
      teamMembers,
      trialLabel,
      canUse: (feature) => planAllows(plan, feature),
      openUpgrade,
      showError: (message) => {
        const r = upgradeReasonFor(message);
        if (r) setReason(r);
        else toast.error(message, { position: 'top-center' });
      },
    }),
    [workspaceSlug, plan, isOwner, teamMembers, trialLabel, openUpgrade],
  );

  return (
    <UpgradeContext.Provider value={api}>
      {children}
      <UpgradeDialog reason={reason} onClose={() => setReason(null)} api={api} />
    </UpgradeContext.Provider>
  );
}

const usd = (n: number) => `$${n.toLocaleString('en-US')}`;

function UpgradeDialog({
  reason,
  onClose,
  api,
}: Readonly<{ reason: UpgradeReason | null; onClose: () => void; api: UpgradeApi }>) {
  const [pending, start] = useTransition();
  const targetPlan: PaidPlanName = reason ? requiredPlanFor(reason, api.plan) : 'pro';
  const details = PLAN_DETAILS[targetPlan];

  const upgrade = () =>
    start(async () => {
      try {
        // Redirects to Polar Checkout; returns { error } otherwise.
        const result = await createCheckoutSession(api.workspaceSlug, targetPlan);
        if (result && 'error' in result && result.error) toast.error(result.error, { position: 'top-center' });
      } catch (error) {
        unstable_rethrow(error);
        toast.error('Could not start checkout. Please try again.', { position: 'top-center' });
      }
    });

  const items: { key: UpgradeReason | 'storage'; label: string }[] = [
    { key: 'members', label: memberLimitLabel(details.maxMembers) },
    ...(Object.entries(PLAN_FEATURES) as [PlanFeature, (typeof PLAN_FEATURES)[PlanFeature]][])
      .filter(([, f]) => (f.plans as readonly PlanName[]).includes(targetPlan))
      .map(([key, f]) => ({ key, label: f.label })),
    { key: 'storage', label: `${formatBytes(details.storageBytes)} of files` },
  ];
  const ordered = [...items].sort((a, b) => Number(b.key === reason) - Number(a.key === reason));

  return (
    <Dialog open={reason !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {reason && (
          <>
            <DialogHeader>
              <DialogTitle>{UPGRADE_TITLES[reason]}</DialogTitle>
              <DialogDescription>
                {api.plan === 'pro' && targetPlan === 'studio'
                  ? `Studio is ${usd(details.priceMonthly)} a month flat for the whole workspace. Switching from Pro immediately charges the prorated difference to your saved payment method.`
                  : `${details.name} is ${usd(details.priceMonthly)} a month flat for the whole workspace, with no per-seat fees.`}
              </DialogDescription>
            </DialogHeader>
            <ul aria-label={`${details.name} includes`} className='space-y-2 text-sm'>
              {ordered.map((item) => (
                <li key={item.key} className={cn('flex gap-2', item.key === reason && 'font-medium')}>
                  <Check className='mt-0.5 size-4 shrink-0 text-primary' aria-hidden />
                  {item.label}
                </li>
              ))}
            </ul>
            <DialogFooter className='items-center gap-2 sm:justify-between'>
              <Link
                href={`/workspaces/${api.workspaceSlug}/settings?tab=billing`}
                onClick={onClose}
                className='text-sm text-muted-foreground underline-offset-4 hover:underline'>
                Compare plans
              </Link>
              {api.isOwner ? (
                <Button onClick={upgrade} disabled={pending}>
                  {pending ? 'Opening checkout…' : `Upgrade to ${details.name}`}
                </Button>
              ) : (
                <p className='text-sm text-muted-foreground'>Ask the workspace owner to upgrade.</p>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** A small tier mark ("Pro" or "Studio") on a control the current plan doesn't include. */
export function ProBadge({
  className,
  plan = 'pro',
}: Readonly<{ className?: string; plan?: PaidPlanName }>) {
  return (
    <Badge variant='secondary' className={cn('ml-auto px-1.5 py-0 text-[10px] font-semibold', className)}>
      {PLAN_DETAILS[plan].name}
    </Badge>
  );
}

/**
 * E2: "Studio trial, 12 days left" in the sidebar, linking to Billing; the
 * owner also gets the way to upgrade. Shown to the team, never to clients.
 */
export function TrialNotice() {
  const { trialLabel, workspaceSlug, isOwner } = useUpgrade();
  if (!trialLabel) return null;
  return (
    <Link
      href={`/workspaces/${workspaceSlug}/settings?tab=billing`}
      aria-label={`Studio trial, ${trialLabel}${isOwner ? '. Upgrade to keep Studio' : ''}`}
      className='block rounded-lg border bg-card p-3 text-sm transition-colors hover:bg-muted/50'>
      <span className='flex items-center justify-between gap-2'>
        <span className='font-medium'>Studio trial</span>
        <span className='text-xs text-muted-foreground'>{trialLabel}</span>
      </span>
      <span className='mt-0.5 block text-xs text-muted-foreground'>
        {isOwner ? 'Upgrade to keep all Studio features.' : 'All Studio features are on during the trial.'}
      </span>
    </Link>
  );
}
