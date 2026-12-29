import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AdminPagination } from '@/features/admin/components/pagination';
import { auditActionLabel, formatAdminDateTime, formatAuditMetadata } from '@/features/admin/format';
import { listAdminAuditLogs } from '@/features/admin/queries';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Audit log' };

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await searchParams;
  const page = Number(sp.page ?? '1') || 1;
  const { rows, total, pageSize } = await listAdminAuditLogs({ page });

  return (
    <div className='space-y-6'>
      <div>
        <h1 className='text-2xl font-semibold tracking-tight'>Audit log</h1>
        <p className='text-sm text-muted-foreground'>
          Every plan override, trial adjustment, and user action taken in the admin console (
          {total.toLocaleString('en-US')} entries).
        </p>
      </div>

      <div className='rounded-lg border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className='w-44'>Time (UTC)</TableHead>
              <TableHead>Actor</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Target</TableHead>
              <TableHead>Details / Reason</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className='h-24 text-center text-sm text-muted-foreground'>
                  No admin actions recorded yet.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((entry) => {
                const detail = formatAuditMetadata(entry.action, entry.metadata);
                return (
                  <TableRow key={entry.id} className='align-top'>
                    <TableCell className='text-xs whitespace-nowrap text-muted-foreground'>
                      {formatAdminDateTime(entry.createdAt)}
                    </TableCell>
                    <TableCell className='text-sm'>{entry.actorEmail}</TableCell>
                    <TableCell>
                      <Badge variant='secondary'>{auditActionLabel(entry.action)}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className='text-sm font-medium'>{entry.targetLabel ?? entry.targetId}</div>
                      <div className='font-mono text-[11px] text-muted-foreground'>
                        {entry.targetType}:{entry.targetId}
                      </div>
                    </TableCell>
                    <TableCell className='max-w-md space-y-0.5 text-sm'>
                      {detail && <div className='text-xs font-medium text-foreground'>{detail}</div>}
                      {entry.reason && <div className='text-xs text-muted-foreground'>{entry.reason}</div>}
                      {!detail && !entry.reason && <span className='text-xs text-muted-foreground'>—</span>}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <AdminPagination basePath='/admin/audit' page={page} pageSize={pageSize} total={total} />
    </div>
  );
}
