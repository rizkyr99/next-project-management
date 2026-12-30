'use client';

import { Logo } from '@/components/brand/logo';
import { LanguageToggle } from '@/components/language-toggle';
import { useLocale } from '@/components/locale-provider';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MARKETING_COPY } from '@/lib/i18n/marketing';
import { Menu } from 'lucide-react';
import Link from 'next/link';

export function SiteHeader() {
  const { locale } = useLocale();
  const t = MARKETING_COPY[locale].nav;

  const navLinks = [
    { href: '/features', label: t.features },
    { href: '/mcp', label: t.mcp },
    { href: '/compare', label: t.compare },
    { href: '/pricing', label: t.pricing },
    { href: '/changelog', label: t.changelog },
  ];

  return (
    <header className='mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6'>
      <div className='flex items-center gap-6'>
        <Link
          href='/'
          aria-label={t.homeAria}
          className='rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring'>
          <Logo />
        </Link>
        <nav aria-label='Main' className='hidden items-center gap-1 md:flex'>
          {navLinks.map((l) => (
            <Button key={l.href} asChild variant='ghost' size='sm' className='text-muted-foreground hover:text-foreground'>
              <Link href={l.href}>{l.label}</Link>
            </Button>
          ))}
        </nav>
      </div>
      <div className='flex items-center gap-1 sm:gap-2'>
        <LanguageToggle />
        {/* Phones follow the system theme; there's only room for the essentials. */}
        <div className='hidden sm:block'>
          <ThemeToggle />
        </div>
        <Button asChild variant='ghost' size='sm' className='hidden sm:inline-flex'>
          <Link href='/login'>{t.login}</Link>
        </Button>
        <Button asChild size='sm'>
          <Link href='/register'>{t.startTrial}</Link>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant='ghost' size='icon' className='md:hidden' aria-label={t.menu}>
              <Menu className='size-5' />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end' className='w-48'>
            {[...navLinks, { href: '/login', label: t.login }].map((l) => (
              <DropdownMenuItem key={l.href} asChild className='py-2.5'>
                <Link href={l.href}>{l.label}</Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
