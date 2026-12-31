import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AdminPagination } from '@/features/admin/components/pagination';
import { WorkspaceAdminActions } from '@/features/admin/components/workspace-actions';
import { formatAdminDate } from '@/features/admin/format';
import {
  listAdminWorkspaces,
  type AdminWorkspaceRow,
  type WorkspacePlanFilter,
} from '@/features/admin/queries';
import { formatBytes, PLAN_DETAILS, trialDaysLeftLabel } from '@/lib/plans';
import { cn } from '@/lib/utils';
import { Search } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Workspaces' };

const FILTERS: { value: WorkspacePlanFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'paid', label: 'Paid' },
  { value: 'override', label: 'Overridden' },
  { value: 'trial', label: 'Trial' },
  { value: 'free', label: 'Free' },
];

function parseFilter(raw?: string): WorkspacePlanFilter {
  if (raw === 'paid' || raw === 'override' || raw === 'trial' || raw === 'free') return raw;
  return 'all';
}

function renderPlanBadge(ws: AdminWorkspaceRow) {
  const planName = PLAN_DETAILS[ws.planState.plan].name;
  switch (ws.source) {
    case 'override':
      return (
        <div className='space-y-0.5'>
          <Badge variant='default'>{planName} · Override</Badge>
          <div className='text-xs text-muted-foreground'>
            {ws.planOverrideEndsAt ? `Until ${formatAdminDate(ws.planOverrideEndsAt)}` : 'Permanent'}
          </div>
          {ws.planOverrideNote && (
            <div className='max-w-52 truncate text-xs text-muted-foreground' title={ws.planOverrideNote}>
              {ws.planOverrideNote}
            </div>
          )}
        </div>
      );
    case 'paid':
      if (ws.planState.paidWith === 'prepaid' && ws.planState.prepaid) {
        return (
          <div className='space-y-0.5'>
            <Badge variant='default'>{PLAN_DETAILS[ws.planState.prepaid.plan].name} · Prepaid</Badge>
            <div className='text-xs text-muted-foreground'>Until {formatAdminDate(ws.planState.prepaid.endsAt)}</div>
          </div>
        );
      }
      return (
        <div className='space-y-0.5'>
          <Badge variant='default'>{planName} · Polar</Badge>
          <div className='text-xs text-muted-foreground'>
            {ws.subscriptionStatus === 'past_due'
              ? 'Past due'
              : ws.polarCurrentPeriodEnd
                ? `Renews ${formatAdminDate(ws.polarCurrentPeriodEnd)}`
                : ws.subscriptionStatus ?? 'active'}
          </div>
        </div>
      );
    case 'trial':
      return (
        <div className='space-y-0.5'>
          <Badge variant='secondary'>Studio trial</Badge>
          {ws.trialEndsAt && (
            <div className='text-xs text-muted-foreground'>
              {trialDaysLeftLabel(ws.trialEndsAt)} ({formatAdminDate(ws.trialEndsAt)})
            </div>
          )}
        </div>
      );
    case 'free':
      return (
        <div className='space-y-0.5'>
          <Badge variant='outline'>Free</Badge>
          {ws.trialEndsAt && (
            <div className='text-xs text-muted-foreground'>Trial ended {formatAdminDate(ws.trialEndsAt)}</div>
          )}
        </div>
      );
  }
}

export default async function AdminWorkspacesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = sp.q?.trim() ?? '';
  const filter = parseFilter(sp.filter);
  const page = Number(sp.page ?? '1') || 1;

  const { rows, total, pageSize } = await listAdminWorkspaces({ q, filter, page });

  return (
    <div className='space-y-6'>
      <div>
        <h1 className='text-2xl font-semibold tracking-tight'>Workspaces</h1>
        <p className='text-sm text-muted-foreground'>
          Manage workspace plans, complimentary overrides, and Studio trials ({total.toLocaleString('en-US')}{' '}
          {total === 1 ? 'workspace' : 'workspaces'}).
        </p>
      </div>

      {/* Search & filter bar */}
      <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
        <form action='/admin/workspaces' method='get' className='flex w-full max-w-md items-center gap-2'>
          {filter !== 'all' && <input type='hidden' name='filter' value={filter} />}
          <div className='relative flex-1'>
            <Search className='pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              name='q'
              defaultValue={q}
              placeholder='Search name, slug, or owner email…'
              className='pl-8'
            />
          </div>
          <Button type='submit' variant='secondary' size='sm'>
            Search
          </Button>
          {q && (
            <Button variant='ghost' size='sm' asChild>
              <Link href={filter !== 'all' ? `/admin/workspaces?filter=${filter}` : '/admin/workspaces'}>Clear</Link>
            </Button>
          )}
        </form>

        <div className='flex flex-wrap items-center gap-1'>
          {FILTERS.map((f) => {
            const params = new URLSearchParams();
            if (q) params.set('q', q);
            if (f.value !== 'all') params.set('filter', f.value);
            const qs = params.toString();
            const active = filter === f.value;
            return (
              <Link
                key={f.value}
                href={qs ? `/admin/workspaces?${qs}` : '/admin/workspaces'}
                className={cn(
                  'rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
                )}>
                {f.label}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Table */}
      <div className='rounded-lg border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Workspace</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead className='text-right'>Team / Guests</TableHead>
              <TableHead className='text-right'>Projects</TableHead>
              <TableHead className='text-right'>Storage</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className='w-12 text-right'>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className='h-24 text-center text-sm text-muted-foreground'>
                  No workspaces match this filter.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((ws) => (
                <TableRow key={ws.id}>
                  <TableCell>
                    <div className='font-medium'>{ws.name}</div>
                    <div className='text-xs text-muted-foreground'>/{ws.slug}</div>
                  </TableCell>
                  <TableCell>
                    <div className='text-sm'>{ws.ownerName}</div>
                    <div className='text-xs text-muted-foreground'>{ws.ownerEmail}</div>
                  </TableCell>
                  <TableCell>{renderPlanBadge(ws)}</TableCell>
                  <TableCell className='text-right tabular-nums'>
                    <span>{ws.teamMembers}</span>
                    {ws.guests > 0 && <span className='text-xs text-muted-foreground'> (+{ws.guests}g)</span>}
                  </TableCell>
                  <TableCell className='text-right tabular-nums'>{ws.projectCount}</TableCell>
                  <TableCell className='text-right tabular-nums'>{formatBytes(ws.storageBytes)}</TableCell>
                  <TableCell className='text-xs text-muted-foreground'>{formatAdminDate(ws.createdAt)}</TableCell>
                  <TableCell className='text-right'>
                    <WorkspaceAdminActions
                      workspaceId={ws.id}
                      workspaceName={ws.name}
                      workspaceSlug={ws.slug}
                      planOverride={ws.planOverride}
                      planOverrideEndsAt={ws.planOverrideEndsAt?.toISOString() ?? null}
                      planOverrideNote={ws.planOverrideNote}
                      onTrial={ws.planState.onTrial}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <AdminPagination
        basePath='/admin/workspaces'
        page={page}
        pageSize={pageSize}
        total={total}
        params={{ q: q || undefined, filter: filter !== 'all' ? filter : undefined }}
      />
    </div>
  );
}
