'use client';

import { useLocale } from '@/components/locale-provider';
import { Button } from '@/components/ui/button';
import { MARKETING_COPY } from '@/lib/i18n/marketing';
import {
  ArrowRight,
  Bot,
  CalendarDays,
  ChartGantt,
  CheckCircle2,
  CopyPlus,
  Filter,
  Flag,
  Hash,
  Home,
  Kanban,
  Layers,
  Link2,
  List,
  Lock,
  Mail,
  MessageSquareLock,
  Paperclip,
  PhoneCall,
  Search,
  Table,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { ProductShot } from './product-shot';

const VIEW_ICONS = [Kanban, List, Table, CalendarDays, ChartGantt, Flag, Layers, Filter, Home];
const CLIENT_ICONS = [Users, MessageSquareLock, CheckCircle2, Link2, Mail, Lock];
const TEAM_ICONS = [Hash, Users, PhoneCall, CopyPlus, Paperclip, Search];

export function FeaturesContent() {
  const { locale } = useLocale();
  const t = MARKETING_COPY[locale].featuresPage;

  return (
    <>
      <section className='mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20'>
        <p className='text-xs font-semibold uppercase tracking-wider text-primary dark:text-blue-400'>{t.eyebrow}</p>
        <h1 className='font-display mt-3 max-w-[18ch] text-4xl font-bold tracking-[-0.035em] sm:text-6xl'>
          {t.title}
        </h1>
        <p className='mt-5 max-w-[60ch] text-lg leading-relaxed text-muted-foreground'>{t.subtitle}</p>
        <div className='mt-8 flex flex-wrap items-center gap-3'>
          <Button asChild size='lg'>
            <Link href='/register'>{t.startTrial}</Link>
          </Button>
          <Button asChild size='lg' variant='outline'>
            <Link href='/pricing'>{t.seePricing}</Link>
          </Button>
        </div>
      </section>

      <section className='border-t bg-mist py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='max-w-2xl space-y-3'>
            <p className='text-xs font-semibold uppercase tracking-wider text-primary dark:text-blue-400'>{t.viewsEyebrow}</p>
            <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>{t.viewsTitle}</h2>
            <p className='text-mist-foreground'>{t.viewsSubtitle}</p>
          </div>
          <ul className='mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3'>
            {t.views.map((v, i) => {
              const Icon = VIEW_ICONS[i];
              return (
                <li key={v.title} className='rounded-xl border bg-background p-6'>
                  <Icon className='size-5 text-primary dark:text-blue-400' aria-hidden />
                  <h3 className='mt-3 font-semibold'>{v.title}</h3>
                  <p className='mt-1.5 text-sm leading-relaxed text-muted-foreground'>{v.body}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className='border-t py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='grid items-center gap-12 lg:grid-cols-[1.1fr_1fr]'>
            <div className='space-y-4'>
              <p className='text-xs font-semibold uppercase tracking-wider text-primary dark:text-blue-400'>{t.clientEyebrow}</p>
              <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>{t.clientTitle}</h2>
              <p className='leading-relaxed text-muted-foreground'>{t.clientSubtitle}</p>
            </div>
            <div className='grid gap-4 sm:grid-cols-2'>
              <ProductShot
                shot='clientBoard'
                alt='Client view of a shared Tide project board.'
                sizes='(min-width: 1024px) 260px, (min-width: 640px) 50vw, 100vw'
                className='shadow-sm'
              />
              <ProductShot
                shot='approval'
                alt='One-click client approval card with Approve and Request changes actions.'
                sizes='(min-width: 1024px) 260px, (min-width: 640px) 50vw, 100vw'
                className='shadow-sm'
              />
            </div>
          </div>

          <ul className='mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3'>
            {t.clientFeatures.map((f, i) => {
              const Icon = CLIENT_ICONS[i];
              return (
                <li key={f.title} className='space-y-2'>
                  <Icon className='size-5 text-primary dark:text-blue-400' aria-hidden />
                  <h3 className='font-semibold'>{f.title}</h3>
                  <p className='text-sm leading-relaxed text-muted-foreground'>{f.body}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className='border-t bg-mist py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='grid items-center gap-12 lg:grid-cols-[1fr_1.1fr]'>
            <ProductShot
              shot='overview'
              alt='Tide workspace overview showing upcoming deadlines, project health and pending client approvals.'
              sizes='(min-width: 1024px) 520px, 100vw'
              className='shadow-sm'
            />
            <div className='space-y-4'>
              <p className='text-xs font-semibold uppercase tracking-wider text-primary dark:text-blue-400'>{t.teamEyebrow}</p>
              <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>{t.teamTitle}</h2>
              <p className='leading-relaxed text-mist-foreground'>{t.teamSubtitle}</p>
            </div>
          </div>

          <ul className='mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3'>
            {t.teamFeatures.map((f, i) => {
              const Icon = TEAM_ICONS[i];
              return (
                <li key={f.title} className='rounded-xl border bg-background p-6'>
                  <Icon className='size-5 text-primary dark:text-blue-400' aria-hidden />
                  <h3 className='mt-3 font-semibold'>{f.title}</h3>
                  <p className='mt-1.5 text-sm leading-relaxed text-muted-foreground'>{f.body}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className='border-t py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='flex flex-col items-start justify-between gap-8 rounded-2xl border bg-card p-8 sm:p-10 md:flex-row md:items-center'>
            <div className='max-w-2xl space-y-3'>
              <span className='inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary dark:text-blue-400'>
                <Bot className='size-3.5' aria-hidden />
                {t.mcpBadge}
              </span>
              <h2 className='font-display text-2xl font-bold tracking-[-0.025em] sm:text-3xl'>{t.mcpTitle}</h2>
              <p className='text-sm leading-relaxed text-muted-foreground'>{t.mcpBody}</p>
            </div>
            <Button asChild size='lg' className='shrink-0'>
              <Link href='/mcp'>
                {t.mcpCta}
                <ArrowRight className='size-4' />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
