import { Logo } from '@/components/brand/logo';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

const NAV_LINKS = [
  { href: '/features', label: 'Features' },
  { href: '/mcp', label: 'MCP' },
  { href: '/compare', label: 'Compare' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/changelog', label: 'Changelog' },
];

export function SiteHeader() {
  return (
    <header className='mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6'>
      <div className='flex items-center gap-6'>
        <Link
          href='/'
          aria-label='Tide home'
          className='rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring'>
          <Logo />
        </Link>
        <nav aria-label='Main' className='hidden items-center gap-1 md:flex'>
          {NAV_LINKS.map((l) => (
            <Button key={l.href} asChild variant='ghost' size='sm' className='text-muted-foreground hover:text-foreground'>
              <Link href={l.href}>{l.label}</Link>
            </Button>
          ))}
        </nav>
      </div>
      <div className='flex items-center gap-1 sm:gap-2'>
        <Button asChild variant='ghost' size='sm' className='sm:inline-flex md:hidden'>
          <Link href='/pricing'>Pricing</Link>
        </Button>
        <ThemeToggle />
        <Button asChild variant='ghost' size='sm'>
          <Link href='/login'>Log in</Link>
        </Button>
        <Button asChild size='sm'>
          <Link href='/register'>Start free trial</Link>
        </Button>
      </div>
    </header>
  );
}
