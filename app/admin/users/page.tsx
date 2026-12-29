import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AdminPagination } from '@/features/admin/components/pagination';
import { UserAdminActions } from '@/features/admin/components/user-actions';
import { formatAdminDate } from '@/features/admin/format';
import { listAdminUsers, type UserFilter } from '@/features/admin/queries';
import { requireAdminPage } from '@/lib/admin';
import { cn } from '@/lib/utils';
import { Search } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Users' };

const FILTERS: { value: UserFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'verified', label: 'Verified' },
  { value: 'unverified', label: 'Unverified' },
];

function parseFilter(raw?: string): UserFilter {
  if (raw === 'verified' || raw === 'unverified') return raw;
  return 'all';
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string; page?: string }>;
}) {
  const [adminSession, sp] = await Promise.all([requireAdminPage(), searchParams]);
  const q = sp.q?.trim() ?? '';
  const filter = parseFilter(sp.filter);
  const page = Number(sp.page ?? '1') || 1;

  const { rows, total, pageSize } = await listAdminUsers({ q, filter, page });

  return (
    <div className='space-y-6'>
      <div>
        <h1 className='text-2xl font-semibold tracking-tight'>Users</h1>
        <p className='text-sm text-muted-foreground'>
          Inspect accounts, verification status, and active sessions ({total.toLocaleString('en-US')}{' '}
          {total === 1 ? 'user' : 'users'}).
        </p>
      </div>

      <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
        <form action='/admin/users' method='get' className='flex w-full max-w-md items-center gap-2'>
          {filter !== 'all' && <input type='hidden' name='filter' value={filter} />}
          <div className='relative flex-1'>
            <Search className='pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input name='q' defaultValue={q} placeholder='Search name or email…' className='pl-8' />
          </div>
          <Button type='submit' variant='secondary' size='sm'>
            Search
          </Button>
          {q && (
            <Button variant='ghost' size='sm' asChild>
              <Link href={filter !== 'all' ? `/admin/users?filter=${filter}` : '/admin/users'}>Clear</Link>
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
                href={qs ? `/admin/users?${qs}` : '/admin/users'}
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

      <div className='rounded-lg border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className='text-right'>Workspaces</TableHead>
              <TableHead className='text-right'>Owned</TableHead>
              <TableHead className='text-right'>Active sessions</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead className='w-16 text-right'>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className='h-24 text-center text-sm text-muted-foreground'>
                  No users match this filter.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className='font-medium'>{u.name}</div>
                    <div className='text-xs text-muted-foreground'>{u.email}</div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={u.emailVerified ? 'secondary' : 'outline'}>
                      {u.emailVerified ? 'Verified' : 'Unverified'}
                    </Badge>
                  </TableCell>
                  <TableCell className='text-right tabular-nums'>{u.workspaceCount}</TableCell>
                  <TableCell className='text-right tabular-nums'>{u.ownedWorkspaceCount}</TableCell>
                  <TableCell className='text-right tabular-nums'>{u.activeSessionCount}</TableCell>
                  <TableCell className='text-xs text-muted-foreground'>{formatAdminDate(u.createdAt)}</TableCell>
                  <TableCell className='text-right'>
                    <UserAdminActions
                      userId={u.id}
                      userEmail={u.email}
                      emailVerified={u.emailVerified}
                      isCurrentAdmin={u.id === adminSession.user.id}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <AdminPagination
        basePath='/admin/users'
        page={page}
        pageSize={pageSize}
        total={total}
        params={{ q: q || undefined, filter: filter !== 'all' ? filter : undefined }}
      />
    </div>
  );
}
