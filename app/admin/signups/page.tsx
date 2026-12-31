import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AdminPagination } from '@/features/admin/components/pagination';
import { formatAdminDate } from '@/features/admin/format';
import { ADMIN_PAGE_SIZE } from '@/features/admin/queries';
import { SIGNUP_PERIODS, SIGNUP_STEPS, signupFunnel, tooEarly } from '@/features/admin/signup-steps';
import { listSignups, SIGNUPS_LIMIT } from '@/features/admin/signups';
import { requireAdminPage } from '@/lib/admin';
import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Signups' };

export default async function AdminSignupsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; page?: string }>;
}) {
  const [, sp] = await Promise.all([requireAdminPage(), searchParams]);
  const days = SIGNUP_PERIODS.find((d) => String(d) === sp.days) ?? 30;
  const now = new Date();
  const signups = await listSignups(days);
  const funnel = signupFunnel(signups, now);
  const lastPage = Math.max(1, Math.ceil(signups.length / ADMIN_PAGE_SIZE));
  const page = Math.min(lastPage, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const rows = signups.slice((page - 1) * ADMIN_PAGE_SIZE, page * ADMIN_PAGE_SIZE);

  return (
    <div className='space-y-6'>
      <div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
        <div>
          <h1 className='text-2xl font-semibold tracking-tight'>Signups</h1>
          <p className='text-sm text-muted-foreground'>
            How far people get after signing up on their own. Invited teammates, clients and admins aren&apos;t counted.
          </p>
        </div>
        <nav aria-label='Period' className='flex items-center gap-1'>
          {SIGNUP_PERIODS.map((d) => (
            <Link
              key={d}
              href={`/admin/signups?days=${d}`}
              aria-current={d === days ? 'page' : undefined}
              className={cn(
                'rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors',
                d === days
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
              )}>
              {d} days
            </Link>
          ))}
        </nav>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className='text-base'>
            {signups.length.toLocaleString('en-US')} {signups.length === 1 ? 'signup' : 'signups'} in the last {days} days
          </CardTitle>
          <CardDescription>
            {signups.length === SIGNUPS_LIMIT
              ? `Only the newest ${SIGNUPS_LIMIT.toLocaleString('en-US')} are counted.`
              : 'Each step is a share of these signups. The last one counts only people who joined over a week ago.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ol aria-label='Steps reached' className='space-y-4'>
            {funnel.map((step) => (
              <li key={step.key} className='grid gap-x-4 gap-y-1.5 sm:grid-cols-[13rem_1fr_9rem] sm:items-center'>
                <span className='text-sm'>{step.label}</span>
                <span aria-hidden className='order-last h-2 overflow-hidden rounded-r bg-muted sm:order-none'>
                  <span className='block h-full rounded-r bg-primary' style={{ width: `${step.percent ?? 0}%` }} />
                </span>
                <span className='text-sm tabular-nums sm:text-right'>
                  {step.percent === null ? (
                    <span className='text-muted-foreground'>Nobody to count yet</span>
                  ) : (
                    <>
                      <span className='font-medium'>{step.percent}%</span>{' '}
                      <span className='text-muted-foreground'>
                        ({step.reached.toLocaleString('en-US')} of {step.outOf.toLocaleString('en-US')})
                      </span>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <div className='rounded-lg border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Person</TableHead>
              <TableHead>Workspace</TableHead>
              {SIGNUP_STEPS.slice(1).map((s) => (
                <TableHead key={s.key} className='text-center'>
                  {s.short}
                </TableHead>
              ))}
              <TableHead>Signed up</TableHead>
              <TableHead>Last change</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className='h-24 text-center text-sm text-muted-foreground'>
                  Nobody signed up on their own in this period.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((person) => (
                <TableRow key={person.id}>
                  <TableCell>
                    <div className='text-sm font-medium'>{person.name}</div>
                    <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
                      {person.email}
                      {!person.emailVerified && <Badge variant='outline'>Unverified</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className='text-sm'>
                    {person.workspaces.length === 0 ? (
                      <span className='text-muted-foreground'>None yet</span>
                    ) : (
                      <>
                        <Link
                          href={`/admin/workspaces?q=${encodeURIComponent(person.workspaces[0].slug)}`}
                          className='underline-offset-4 hover:underline'>
                          {person.workspaces[0].name}
                        </Link>
                        {person.workspaces.length > 1 && (
                          <span className='text-xs text-muted-foreground'> +{person.workspaces.length - 1} more</span>
                        )}
                      </>
                    )}
                  </TableCell>
                  {SIGNUP_STEPS.slice(1).map((s) => (
                    <TableCell key={s.key} className='text-center text-xs text-muted-foreground'>
                      {person[s.key] ? (
                        <Check role='img' aria-label='Yes' className='mx-auto size-4 text-foreground' />
                      ) : tooEarly(s.key, person.signedUpAt, now) ? (
                        'Too early'
                      ) : (
                        'No'
                      )}
                    </TableCell>
                  ))}
                  <TableCell className='text-xs text-muted-foreground'>{formatAdminDate(person.signedUpAt)}</TableCell>
                  <TableCell className='text-xs text-muted-foreground'>{formatAdminDate(person.lastActiveAt)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <AdminPagination
        basePath='/admin/signups'
        page={page}
        pageSize={ADMIN_PAGE_SIZE}
        total={signups.length}
        params={{ days: String(days) }}
      />
    </div>
  );
}
