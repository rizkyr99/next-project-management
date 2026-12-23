import { Logo } from '@/components/brand/logo';
import Link from 'next/link';
import { SITE_TAGLINE } from '@/lib/site';

const PRODUCT_LINKS = [
  { href: '/features', label: 'Features' },
  { href: '/mcp', label: 'MCP & AI' },
  { href: '/compare', label: 'Compare' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/changelog', label: 'Changelog' },
];

const RESOURCE_LINKS = [
  { href: '/help', label: 'Help' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: '/login', label: 'Log in' },
];

export function SiteFooter() {
  return (
    <footer className='border-t'>
      <div className='mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-12 sm:flex-row sm:items-start sm:justify-between sm:px-6'>
        <div className='max-w-xs space-y-2'>
          <Logo />
          <p className='text-sm text-muted-foreground'>{SITE_TAGLINE}.</p>
        </div>
        <nav aria-label='Footer' className='grid grid-cols-2 gap-10 text-sm sm:gap-16'>
          <div className='space-y-3'>
            <p className='font-medium text-foreground'>Product</p>
            <ul className='space-y-2'>
              {PRODUCT_LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className='text-muted-foreground hover:text-foreground'>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className='space-y-3'>
            <p className='font-medium text-foreground'>Resources</p>
            <ul className='space-y-2'>
              {RESOURCE_LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className='text-muted-foreground hover:text-foreground'>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </div>
    </footer>
  );
}
