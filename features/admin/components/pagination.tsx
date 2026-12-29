import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';

interface AdminPaginationProps {
  basePath: string;
  page: number;
  pageSize: number;
  total: number;
  params?: Record<string, string | undefined>;
}

function buildHref(basePath: string, page: number, params?: Record<string, string | undefined>) {
  const sp = new URLSearchParams();
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v) sp.set(k, v);
    }
  }
  if (page > 1) sp.set('page', String(page));
  const qs = sp.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function AdminPagination({ basePath, page, pageSize, total, params }: Readonly<AdminPaginationProps>) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (totalPages <= 1) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className='flex items-center justify-between gap-4 border-t pt-4 text-sm'>
      <span className='text-muted-foreground'>
        Showing {start}–{end} of {total}
      </span>
      <div className='flex items-center gap-2'>
        {page > 1 ? (
          <Button variant='outline' size='sm' asChild>
            <Link href={buildHref(basePath, page - 1, params)}>
              <ChevronLeft className='mr-1 size-4' aria-hidden />
              Previous
            </Link>
          </Button>
        ) : (
          <Button variant='outline' size='sm' disabled>
            <ChevronLeft className='mr-1 size-4' aria-hidden />
            Previous
          </Button>
        )}
        <span className='text-xs text-muted-foreground'>
          Page {page} of {totalPages}
        </span>
        {page < totalPages ? (
          <Button variant='outline' size='sm' asChild>
            <Link href={buildHref(basePath, page + 1, params)}>
              Next
              <ChevronRight className='ml-1 size-4' aria-hidden />
            </Link>
          </Button>
        ) : (
          <Button variant='outline' size='sm' disabled>
            Next
            <ChevronRight className='ml-1 size-4' aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
}
