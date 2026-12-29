import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { auditActionLabel, formatAdminDateTime, formatAuditMetadata } from '@/features/admin/format';
import { getAdminOverview } from '@/features/admin/queries';
import { formatBytes, PLAN_DETAILS } from '@/lib/plans';
import { ArrowRight, Building2, HardDrive, MessageSquare, Users } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Overview' };

export default async function AdminOverviewPage() {
  const data = await getAdminOverview();
  const paidTotal = data.workspaces.paidPro + data.workspaces.paidStudio;
  const estMrrUsd =
    data.workspaces.paidPro * PLAN_DETAILS.pro.priceMonthly +
    data.workspaces.paidStudio * PLAN_DETAILS.studio.priceMonthly;

  return (
    <div className='space-y-6'>
      <div>
        <h1 className='text-2xl font-semibold tracking-tight'>Overview</h1>
        <p className='text-sm text-muted-foreground'>
          Account, workspace, plan, and feedback snapshot across Tide.
        </p>
      </div>

      {/* Top KPI row */}
      <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        <Card>
          <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
            <CardTitle className='text-sm font-medium text-muted-foreground'>Users</CardTitle>
            <Users className='size-4 text-muted-foreground' aria-hidden />
          </CardHeader>
          <CardContent>
            <div className='text-2xl font-semibold tabular-nums'>{data.users.total.toLocaleString('en-US')}</div>
            <p className='mt-1 text-xs text-muted-foreground'>
              {data.users.verified.toLocaleString('en-US')} verified · +{data.users.last7d} last 7d
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
            <CardTitle className='text-sm font-medium text-muted-foreground'>Workspaces</CardTitle>
            <Building2 className='size-4 text-muted-foreground' aria-hidden />
          </CardHeader>
          <CardContent>
            <div className='text-2xl font-semibold tabular-nums'>{data.workspaces.total.toLocaleString('en-US')}</div>
            <p className='mt-1 text-xs text-muted-foreground'>
              {paidTotal} paid · {data.workspaces.overridden} comped · {data.workspaces.trial} trial
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
            <CardTitle className='text-sm font-medium text-muted-foreground'>Est. MRR (USD)</CardTitle>
            <Badge variant='secondary' className='text-[11px]'>
              Polar
            </Badge>
          </CardHeader>
          <CardContent>
            <div className='text-2xl font-semibold tabular-nums'>${estMrrUsd.toLocaleString('en-US')}</div>
            <p className='mt-1 text-xs text-muted-foreground'>
              {data.workspaces.paidPro} Pro · {data.workspaces.paidStudio} Studio
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
            <CardTitle className='text-sm font-medium text-muted-foreground'>Usage &amp; Storage</CardTitle>
            <HardDrive className='size-4 text-muted-foreground' aria-hidden />
          </CardHeader>
          <CardContent>
            <div className='text-2xl font-semibold tabular-nums'>{formatBytes(data.content.storageBytes)}</div>
            <p className='mt-1 text-xs text-muted-foreground'>
              {data.content.projects.toLocaleString('en-US')} projects · {data.content.tasks.toLocaleString('en-US')}{' '}
              tasks
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Plan breakdown */}
      <Card>
        <CardHeader className='flex flex-row items-center justify-between gap-4'>
          <div>
            <CardTitle className='text-base'>Workspace plans</CardTitle>
            <CardDescription>Click any tier to jump straight to those workspaces.</CardDescription>
          </div>
          <Link
            href='/admin/workspaces'
            className='inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground'>
            All workspaces
            <ArrowRight className='size-3.5' aria-hidden />
          </Link>
        </CardHeader>
        <CardContent>
          <div className='grid gap-3 sm:grid-cols-4'>
            {[
              { label: 'Paid (Polar)', count: paidTotal, filter: 'paid', hint: `${data.workspaces.paidPro} Pro, ${data.workspaces.paidStudio} Studio` },
              { label: 'Overridden / Comped', count: data.workspaces.overridden, filter: 'override', hint: 'Internal, partner or promo' },
              { label: 'Active Studio trial', count: data.workspaces.trial, filter: 'trial', hint: '14-day in-app trial' },
              { label: 'Free', count: data.workspaces.free, filter: 'free', hint: 'No active sub, override, or trial' },
            ].map((item) => (
              <Link
                key={item.filter}
                href={`/admin/workspaces?filter=${item.filter}`}
                className='rounded-lg border p-3.5 transition-colors hover:bg-muted/50'>
                <div className='text-xs font-medium text-muted-foreground'>{item.label}</div>
                <div className='mt-1 text-xl font-semibold tabular-nums'>{item.count.toLocaleString('en-US')}</div>
                <div className='mt-0.5 text-xs text-muted-foreground'>{item.hint}</div>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Recent feedback & audit activity */}
      <div className='grid gap-6 lg:grid-cols-2'>
        <Card>
          <CardHeader className='flex flex-row items-center justify-between gap-4'>
            <div className='flex items-center gap-2'>
              <MessageSquare className='size-4 text-muted-foreground' aria-hidden />
              <div>
                <CardTitle className='text-base'>Recent feedback</CardTitle>
                <CardDescription>{data.content.feedbackCount} total submissions</CardDescription>
              </div>
            </div>
            <Link
              href='/admin/feedback'
              className='inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground'>
              View all
              <ArrowRight className='size-3.5' aria-hidden />
            </Link>
          </CardHeader>
          <CardContent>
            {data.recentFeedback.length === 0 ? (
              <p className='text-sm text-muted-foreground'>No feedback submitted yet.</p>
            ) : (
              <ul className='divide-y'>
                {data.recentFeedback.map((item) => (
                  <li key={item.id} className='space-y-1 py-3 first:pt-0 last:pb-0'>
                    <p className='line-clamp-2 text-sm'>{item.message}</p>
                    <div className='flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground'>
                      <span>{item.userEmail ?? 'Unknown user'}</span>
                      {item.workspaceSlug && (
                        <>
                          <span>·</span>
                          <span>{item.workspaceSlug}</span>
                        </>
                      )}
                      <span>·</span>
                      <span>{formatAdminDateTime(item.createdAt)} UTC</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className='flex flex-row items-center justify-between gap-4'>
            <div>
              <CardTitle className='text-base'>Recent admin activity</CardTitle>
              <CardDescription>Latest actions recorded in the audit log.</CardDescription>
            </div>
            <Link
              href='/admin/audit'
              className='inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground'>
              View all
              <ArrowRight className='size-3.5' aria-hidden />
            </Link>
          </CardHeader>
          <CardContent>
            {data.recentAudit.length === 0 ? (
              <p className='text-sm text-muted-foreground'>No admin actions recorded yet.</p>
            ) : (
              <ul className='divide-y'>
                {data.recentAudit.map((entry) => {
                  const detail = formatAuditMetadata(entry.action, entry.metadata);
                  return (
                    <li key={entry.id} className='space-y-1 py-2.5 first:pt-0 last:pb-0'>
                      <div className='flex flex-wrap items-center justify-between gap-2 text-sm'>
                        <span className='font-medium'>{auditActionLabel(entry.action)}</span>
                        <span className='text-xs text-muted-foreground'>{formatAdminDateTime(entry.createdAt)} UTC</span>
                      </div>
                      <div className='text-xs text-muted-foreground'>
                        <span className='text-foreground'>{entry.targetLabel ?? entry.targetId}</span>
                        {detail ? ` · ${detail}` : ''} · by {entry.actorEmail}
                      </div>
                      {entry.reason && <p className='text-xs text-muted-foreground italic'>“{entry.reason}”</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
