'use client';

import { useLocale } from '@/components/locale-provider';
import { Button } from '@/components/ui/button';
import { MARKETING_COPY } from '@/lib/i18n/marketing';
import { Bot, CheckCircle2, KeyRound, Layers, Lock, ShieldCheck, Terminal, Zap } from 'lucide-react';
import Link from 'next/link';

const SECURITY_ICONS = [KeyRound, ShieldCheck, Lock, Zap];

export function McpContent() {
  const { locale } = useLocale();
  const t = MARKETING_COPY[locale].mcpPage;

  return (
    <>
      <section className='mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20'>
        <span className='inline-flex items-center gap-1.5 rounded-full border bg-muted/60 px-3 py-1 text-xs font-medium text-foreground'>
          <Bot className='size-3.5 text-primary dark:text-blue-400' aria-hidden />
          {t.badge}
        </span>
        <h1 className='font-display mt-4 max-w-[18ch] text-4xl font-bold tracking-[-0.035em] sm:text-6xl'>
          {t.title}
        </h1>
        <p className='mt-5 max-w-[60ch] text-lg leading-relaxed text-muted-foreground'>{t.subtitle}</p>
        <div className='mt-8 flex flex-wrap items-center gap-3'>
          <Button asChild size='lg'>
            <Link href='/register'>{t.startTrial}</Link>
          </Button>
          <Button asChild size='lg' variant='outline'>
            <Link href='/features'>{t.seeFeatures}</Link>
          </Button>
        </div>
        <div className='mt-8 flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
          <span className='font-medium text-foreground'>{t.worksWith}</span>
          {t.clients.map((c) => (
            <span key={c} className='rounded-md border bg-card px-2.5 py-1'>
              {c}
            </span>
          ))}
        </div>
      </section>

      <section className='border-t bg-mist py-20 sm:py-24'>
        <div className='mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.15fr]'>
          <div className='space-y-4'>
            <p className='text-xs font-semibold uppercase tracking-wider text-primary dark:text-blue-400'>{t.setupEyebrow}</p>
            <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>{t.setupTitle}</h2>
            <p className='leading-relaxed text-mist-foreground'>{t.setupBody}</p>
            <ul className='space-y-2 pt-2 text-sm text-mist-foreground'>
              {t.setupBullets.map((b) => (
                <li key={b} className='flex items-center gap-2'>
                  <CheckCircle2 className='size-4 shrink-0 text-primary dark:text-blue-400' aria-hidden />
                  {b}
                </li>
              ))}
            </ul>
          </div>

          <div className='overflow-hidden rounded-xl border bg-zinc-950 text-zinc-100 shadow-lg'>
            <div className='flex items-center gap-2 border-b border-zinc-800 px-4 py-2.5 text-xs text-zinc-400'>
              <Terminal className='size-3.5' aria-hidden />
              <span>{t.configHeader}</span>
            </div>
            <pre
              // Focusable, so the keyboard can scroll it sideways.
              tabIndex={0}
              role='region'
              aria-label={t.configHeader}
              className='overflow-x-auto p-5 font-mono text-xs leading-relaxed text-zinc-200 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-zinc-300 sm:text-sm'>
              <code>{`# Gemini CLI
gemini mcp add --scope user --transport http tide https://your-tide-domain/api/mcp

# JSON config (Claude / Cursor / Antigravity)
{
  "mcpServers": {
    "tide": {
      "serverUrl": "https://your-tide-domain/api/mcp"
    }
  }
}`}</code>
            </pre>
          </div>
        </div>
      </section>

      <section className='border-t py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='max-w-2xl space-y-3'>
            <p className='text-xs font-semibold uppercase tracking-wider text-primary dark:text-blue-400'>{t.workflowsEyebrow}</p>
            <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>{t.workflowsTitle}</h2>
          </div>
          <div className='mt-10 grid gap-6 md:grid-cols-2'>
            {t.examples.map((ex) => (
              <div key={ex.prompt} className='flex flex-col justify-between rounded-xl border bg-card p-6'>
                <div>
                  <p className='text-sm font-medium leading-relaxed text-foreground'>{ex.prompt}</p>
                  <p className='mt-4 rounded-md bg-muted px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground'>
                    {ex.calls}
                  </p>
                </div>
                <p className='mt-4 text-sm text-muted-foreground'>{ex.outcome}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className='border-t bg-mist py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary dark:text-blue-400'>
            <Layers className='size-4' aria-hidden />
            <span>{t.toolsEyebrow}</span>
          </div>
          <h2 className='font-display mt-2 text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>{t.toolsTitle}</h2>
          <div className='mt-10 grid gap-4 sm:grid-cols-2'>
            {t.tools.map((tool) => (
              <div key={tool.name} className='rounded-xl border bg-background p-4'>
                <code className='rounded bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground'>
                  {tool.name}
                </code>
                <p className='mt-2 text-sm text-muted-foreground'>{tool.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className='border-t py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='max-w-2xl space-y-3'>
            <p className='text-xs font-semibold uppercase tracking-wider text-primary dark:text-blue-400'>{t.securityEyebrow}</p>
            <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>{t.securityTitle}</h2>
          </div>
          <ul className='mt-10 grid gap-8 sm:grid-cols-2'>
            {t.securityPoints.map((pt, i) => {
              const Icon = SECURITY_ICONS[i];
              return (
                <li key={pt.title} className='flex gap-4'>
                  <Icon className='mt-0.5 size-5 shrink-0 text-primary dark:text-blue-400' aria-hidden />
                  <div className='space-y-1'>
                    <h3 className='font-semibold'>{pt.title}</h3>
                    <p className='text-sm leading-relaxed text-muted-foreground'>{pt.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className='border-t bg-mist'>
        <div className='mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center md:justify-between'>
          <h2 className='font-display max-w-[24ch] text-3xl font-bold tracking-[-0.03em]'>{t.bottomTitle}</h2>
          <Button asChild size='lg'>
            <Link href='/register'>{t.bottomCta}</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
