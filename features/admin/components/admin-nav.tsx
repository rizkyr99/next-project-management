'use client';

import { cn } from '@/lib/utils';
import { Building2, LayoutDashboard, MessageSquare, ScrollText, UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV_ITEMS = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/admin/signups', label: 'Signups', icon: UserPlus, exact: false },
  { href: '/admin/workspaces', label: 'Workspaces', icon: Building2, exact: false },
  { href: '/admin/users', label: 'Users', icon: Users, exact: false },
  { href: '/admin/feedback', label: 'Feedback', icon: MessageSquare, exact: false },
  { href: '/admin/audit', label: 'Audit log', icon: ScrollText, exact: false },
] as const;

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav aria-label='Admin navigation' className='flex items-center gap-1 overflow-x-auto'>
      {NAV_ITEMS.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              active
                ? 'bg-secondary text-secondary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}>
            <Icon className='size-4' aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
