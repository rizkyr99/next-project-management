'use client';

import { useLocale } from '@/components/locale-provider';
import { Button } from '@/components/ui/button';
import { MARKETING_COPY } from '@/lib/i18n/marketing';
import { STUDIO_URL } from '@/lib/site';
import clientApproval from '@/public/marketing/client-approval.webp';
import clientBoard from '@/public/marketing/client-board.webp';
import milestones from '@/public/marketing/milestones.webp';
import workspaceTimeline from '@/public/marketing/workspace-timeline.webp';
import { ArrowRight, Bot, ChartGantt, CopyPlus, Hash, Link2, Mail, MessageSquareLock } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CostCalculator } from './cost-calculator';
import { PricingTable } from './pricing-table';

const FEATURE_ICONS = [MessageSquareLock, ChartGantt, Hash, CopyPlus, Link2, Mail];
const STEP_IMAGES = [
  { image: milestones },
  { image: clientBoard },
  { image: clientApproval, imageClass: 'max-w-[560px]' },
  // The one step about breadth: the whole roadmap, at full width.
  { image: workspaceTimeline, wide: true },
];

export function HomeContent({ hero }: Readonly<{ hero: ReactNode }>) {
  const { locale } = useLocale();
  const t = MARKETING_COPY[locale].home;

  return (
    <>
      {/* Hero */}
      <section aria-labelledby='hero-title' className='relative overflow-hidden'>
        <div className='mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-20'>
          <div className='mb-5 inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border bg-card px-3 py-1.5 sm:rounded-full sm:py-1 text-xs text-muted-foreground'>
            <span className='font-medium text-primary'>{t.newBadge}</span>
            <span>{t.newBanner}</span>
            <Link href='/changelog' className='font-medium text-foreground hover:underline'>
              {t.seeUpdates}
            </Link>
          </div>
          <h1
            id='hero-title'
            className='font-display max-w-[14ch] text-[clamp(2.6rem,6.4vw,5rem)] font-bold leading-[1.02] tracking-[-0.035em] text-balance'>
            {t.heroTitle}
          </h1>
          <p className='mt-6 max-w-[58ch] text-lg leading-relaxed text-muted-foreground'>{t.heroBody}</p>
          <div className='mt-8 flex flex-wrap items-center gap-3'>
            <Button asChild size='lg'>
              <Link href='/register'>{t.startTrial}</Link>
            </Button>
            <Button asChild size='lg' variant='outline'>
              <Link href='/features'>{t.exploreFeatures}</Link>
            </Button>
          </div>
          <p className='mt-4 text-sm text-muted-foreground'>{t.heroFootnote}</p>
        </div>

        <div className='relative mt-14 sm:mt-20'>
          <div aria-hidden className='absolute inset-x-0 bottom-0 top-1/2 bg-mist' />
          <div className='relative mx-auto max-w-6xl px-4 sm:px-6'>
            <div className='animate-rise motion-reduce:animate-none overflow-hidden rounded-xl border bg-card shadow-[0_24px_60px_-24px_rgb(30_40_110/0.35)]'>
              {hero}
            </div>
          </div>
        </div>
      </section>

      {/* How a client job runs, step by step */}
      <section aria-labelledby='story-title' className='bg-mist pb-20 pt-16 sm:pb-28 sm:pt-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='max-w-2xl'>
            <h2 id='story-title' className='font-display text-3xl font-bold tracking-[-0.03em] text-balance sm:text-4xl'>
              {t.storyHeading}
            </h2>
            <p className='mt-4 text-lg leading-relaxed text-mist-foreground'>{t.storyIntro}</p>
          </div>
          <ol className='mt-16 space-y-20 sm:mt-20 sm:space-y-28'>
            {t.moments.map((m, i) => (
              <Step key={m.title} number={i + 1} {...m} {...STEP_IMAGES[i]} />
            ))}
          </ol>
        </div>
      </section>

      {/* Features */}
      <section aria-labelledby='features-title' className='mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28'>
        <div className='flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end'>
          <h2 id='features-title' className='font-display max-w-[20ch] text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>
            {t.featuresHeading}
          </h2>
          <Button asChild variant='ghost' size='sm'>
            <Link href='/features'>
              {t.seeAllFeatures}
              <ArrowRight className='size-4' />
            </Link>
          </Button>
        </div>
        <ul className='mt-12 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3'>
          {t.features.map((f, i) => {
            const Icon = FEATURE_ICONS[i];
            return (
              <li key={f.title} className='space-y-2'>
                <Icon className='size-5 text-primary' aria-hidden />
                <h3 className='font-semibold'>{f.title}</h3>
                <p className='text-sm leading-relaxed text-muted-foreground'>{f.body}</p>
              </li>
            );
          })}
        </ul>

        {/* MCP spotlight */}
        <div className='mt-16 flex flex-col items-start justify-between gap-6 rounded-2xl border bg-mist p-6 sm:p-8 md:flex-row md:items-center'>
          <div className='max-w-2xl space-y-2'>
            <span className='inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary'>
              <Bot className='size-4' aria-hidden />
              {t.mcpEyebrow}
            </span>
            <h3 className='font-display text-2xl font-bold tracking-tight'>{t.mcpTitle}</h3>
            <p className='text-sm leading-relaxed text-mist-foreground'>{t.mcpBody}</p>
          </div>
          <Button asChild variant='outline' className='shrink-0 bg-background'>
            <Link href='/mcp'>
              {t.mcpCta}
              <ArrowRight className='size-4' />
            </Link>
          </Button>
        </div>
      </section>

      {/* Pricing */}
      <section aria-labelledby='pricing-title' className='border-t'>
        <div className='mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28'>
          <div className='flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end'>
            <div>
              <h2 id='pricing-title' className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>
                {t.pricingHeading}
              </h2>
              <p className='mt-3 max-w-[60ch] text-muted-foreground'>{t.pricingSubtitle}</p>
            </div>
            <Button asChild variant='ghost' size='sm'>
              <Link href='/compare'>
                {t.compareLink}
                <ArrowRight className='size-4' />
              </Link>
            </Button>
          </div>
          <div className='mt-10'>
            <PricingTable />
          </div>
          <div className='mt-10'>
            <CostCalculator compact />
          </div>
        </div>
      </section>

      {/* Studio story strip */}
      <section className='border-t bg-mist py-16 sm:py-20'>
        <div className='mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center'>
          <div className='max-w-2xl space-y-2.5'>
            <p className='text-xs font-semibold uppercase tracking-wider text-primary'>{t.studioEyebrow}</p>
            <h2 className='font-display text-2xl font-bold tracking-[-0.025em] sm:text-3xl'>{t.studioTitle}</h2>
            <p className='text-sm leading-relaxed text-mist-foreground'>{t.studioBody}</p>
          </div>
          <Button asChild variant='outline' className='shrink-0 bg-background'>
            <a href={STUDIO_URL} target='_blank' rel='noopener noreferrer'>
              {t.studioLinkLabel}
              <ArrowRight className='size-4' />
            </a>
          </Button>
        </div>
      </section>

      {/* FAQ */}
      <section aria-labelledby='faq-title' className='border-t'>
        <div className='mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1fr_2fr]'>
          <h2 id='faq-title' className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>
            {t.faqHeading}
          </h2>
          <div className='divide-y border-y'>
            {t.faq.map(({ q, a }) => (
              <details key={q} className='group py-5'>
                <summary className='flex cursor-pointer list-none items-center justify-between gap-6 font-medium [&::-webkit-details-marker]:hidden'>
                  {q}
                  <span
                    aria-hidden
                    className='text-xl leading-none text-muted-foreground transition-transform group-open:rotate-45'>
                    +
                  </span>
                </summary>
                <p className='mt-3 max-w-[65ch] leading-relaxed text-muted-foreground'>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className='border-t bg-mist'>
        <div className='mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center md:justify-between'>
          <h2 className='font-display max-w-[22ch] text-3xl font-bold tracking-[-0.03em]'>{t.bottomTitle}</h2>
          <Button asChild size='lg'>
            <Link href='/register'>{t.bottomCta}</Link>
          </Button>
        </div>
      </section>
    </>
  );
}

function Step({
  number,
  step,
  title,
  body,
  plans,
  image,
  alt,
  imageClass,
  wide,
}: Readonly<{
  number: number;
  step: string;
  title: string;
  body: string[];
  plans: string;
  image: typeof milestones;
  alt: string;
  imageClass?: string;
  wide?: boolean;
}>) {
  // Sides alternate, so the eye zigzags down the steps.
  const reverse = !wide && number % 2 === 0;
  return (
    <li className={
        wide
          ? 'space-y-10'
          : `grid items-center gap-10 md:gap-16 ${reverse ? 'md:grid-cols-[3fr_2fr]' : 'md:grid-cols-[2fr_3fr]'}`
      }>
      <div className={reverse ? 'md:order-2' : ''}>
        <p className='flex items-center gap-2.5 text-sm font-semibold'>
          <span
            aria-hidden
            className='flex size-6 items-center justify-center rounded-full bg-primary text-xs tabular-nums text-primary-foreground'>
            {number}
          </span>
          {step}
        </p>
        <h3 className='mt-3 font-display text-2xl font-bold tracking-[-0.025em] text-balance sm:text-3xl'>{title}</h3>
        <div className={wide ? 'md:grid md:grid-cols-2 md:gap-12' : undefined}>
          {body.map((p) => (
            <p key={p} className='mt-4 max-w-[48ch] leading-relaxed text-mist-foreground'>
              {p}
            </p>
          ))}
        </div>
        <p className='mt-4 text-sm font-medium text-mist-foreground'>{plans}</p>
      </div>
      <div className={reverse ? 'md:order-1' : ''}>
        <Image
          src={image}
          alt={alt}
          sizes={wide ? '(min-width: 1152px) 1104px, 100vw' : '(min-width: 768px) 60vw, 100vw'}
          className={`h-auto w-full rounded-xl border bg-card shadow-[0_18px_44px_-22px_rgb(30_40_110/0.35)] ${imageClass ?? ''}`}
        />
      </div>
    </li>
  );
}
