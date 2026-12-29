import { SentryUser } from '@/components/sentry-user';
import { Badge } from '@/components/ui/badge';
import { AdminNav } from '@/features/admin/components/admin-nav';
import { requireAdminPage } from '@/lib/admin';
import { ArrowLeft, Shield } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: { default: 'Admin · Tide', template: '%s · Admin · Tide' },
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdminPage();

  return (
    <div className='min-h-screen bg-background'>
      <SentryUser id={session.user.id} />
      <header className='sticky top-0 z-20 border-b bg-background/95 backdrop-blur'>
        <div className='mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6'>
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <div className='flex items-center gap-2.5'>
              <Link href='/admin' className='inline-flex items-center gap-2 text-sm font-semibold tracking-tight'>
                <Shield className='size-4 text-primary' aria-hidden />
                <span>Tide Admin</span>
              </Link>
              <Badge variant='secondary' className='text-xs'>
                Internal
              </Badge>
            </div>
            <div className='flex items-center gap-4 text-xs text-muted-foreground'>
              <span className='hidden sm:inline'>{session.user.email}</span>
              <Link
                href='/home'
                className='inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground'>
                <ArrowLeft className='size-3.5' aria-hidden />
                Back to app
              </Link>
            </div>
          </div>
          <AdminNav />
        </div>
      </header>
      <main className='mx-auto max-w-7xl px-4 py-6 sm:px-6'>{children}</main>
    </div>
  );
}
