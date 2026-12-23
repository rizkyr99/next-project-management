import { STUDIO_NAME, STUDIO_URL } from '@/lib/site';

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className='min-h-dvh bg-background flex flex-col items-center justify-between px-4 py-6'>
      <div aria-hidden />
      <div className='w-full flex items-center justify-center'>{children}</div>
      <p className='mt-6 text-xs text-muted-foreground'>
        Tide · Built by{' '}
        <a
          href={STUDIO_URL}
          target='_blank'
          rel='noopener noreferrer'
          className='font-medium text-foreground underline-offset-4 hover:underline'>
          {STUDIO_NAME}
        </a>
      </p>
    </div>
  );
}
