import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AdminPagination } from '@/features/admin/components/pagination';
import { formatAdminDateTime } from '@/features/admin/format';
import { listAdminFeedback } from '@/features/admin/queries';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Feedback' };

export default async function AdminFeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await searchParams;
  const page = Number(sp.page ?? '1') || 1;
  const { rows, total, pageSize } = await listAdminFeedback({ page });

  return (
    <div className='space-y-6'>
      <div>
        <h1 className='text-2xl font-semibold tracking-tight'>Feedback</h1>
        <p className='text-sm text-muted-foreground'>
          In-app messages submitted from the help menu ({total.toLocaleString('en-US')} total).
        </p>
      </div>

      <div className='rounded-lg border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className='w-44'>Submitted (UTC)</TableHead>
              <TableHead className='w-56'>From</TableHead>
              <TableHead>Message</TableHead>
              <TableHead className='w-48'>Context</TableHead>
              <TableHead className='w-28 text-right'>Email</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className='h-24 text-center text-sm text-muted-foreground'>
                  No feedback yet.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((item) => (
                <TableRow key={item.id} className='align-top'>
                  <TableCell className='text-xs whitespace-nowrap text-muted-foreground'>
                    {formatAdminDateTime(item.createdAt)}
                  </TableCell>
                  <TableCell>
                    <div className='text-sm font-medium'>{item.userName ?? 'Deleted user'}</div>
                    <div className='text-xs text-muted-foreground'>{item.userEmail ?? '—'}</div>
                  </TableCell>
                  <TableCell className='max-w-xl whitespace-pre-wrap text-sm'>{item.message}</TableCell>
                  <TableCell className='text-xs text-muted-foreground'>
                    {item.workspaceName && (
                      <div className='font-medium text-foreground'>
                        {item.workspaceName} ({item.workspaceSlug})
                      </div>
                    )}
                    {item.page && (
                      <div className='max-w-44 truncate font-mono text-[11px]' title={item.page}>
                        {item.page}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className='text-right'>
                    <Badge variant={item.emailedAt ? 'secondary' : 'outline'}>
                      {item.emailedAt ? 'Emailed' : 'Saved only'}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <AdminPagination basePath='/admin/feedback' page={page} pageSize={pageSize} total={total} />
    </div>
  );
}
