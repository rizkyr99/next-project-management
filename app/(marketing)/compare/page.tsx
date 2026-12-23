import { Button } from '@/components/ui/button';
import { PLAN_DETAILS } from '@/lib/plans';
import { Check, Minus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CostCalculator } from '../_components/cost-calculator';

export const metadata: Metadata = {
  title: 'Compare Tide',
  description:
    'See how Tide’s flat monthly workspace pricing, free client guests, approvals and built-in MCP compare to Linear, Asana, ClickUp and Basecamp.',
  alternates: { canonical: '/compare' },
};

type Cell = true | false | string;

const ROWS: { label: string; tide: Cell; linear: Cell; asana: Cell; clickup: Cell; basecamp: Cell }[] = [
  {
    label: 'Pricing model',
    tide: `Flat ($${PLAN_DETAILS.pro.priceMonthly} or $${PLAN_DETAILS.studio.priceMonthly}/mo)`,
    linear: 'Per seat ($8+/user)',
    asana: 'Per seat ($11+/user)',
    clickup: 'Per seat ($7+/user)',
    basecamp: 'Per seat ($15) or $299 flat',
  },
  {
    label: '8-person team cost',
    tide: `$${PLAN_DETAILS.pro.priceMonthly} to $${PLAN_DETAILS.studio.priceMonthly}/mo`,
    linear: '$64/mo',
    asana: '$88/mo',
    clickup: '$56/mo',
    basecamp: '$120/mo',
  },
  {
    label: 'Free client guests',
    tide: true,
    linear: false,
    asana: 'Limited',
    clickup: 'Limited',
    basecamp: true,
  },
  {
    label: 'Internal vs. client-shared comments',
    tide: true,
    linear: false,
    asana: false,
    clickup: false,
    basecamp: true,
  },
  {
    label: 'One-click client approvals',
    tide: true,
    linear: false,
    asana: 'Higher tier',
    clickup: 'Add-on / setup',
    basecamp: false,
  },
  {
    label: 'Read-only share links (no login)',
    tide: true,
    linear: false,
    asana: true,
    clickup: true,
    basecamp: false,
  },
  {
    label: 'Board, List, Table, Calendar, Timeline',
    tide: true,
    linear: 'Board, List, Roadmap',
    asana: true,
    clickup: true,
    basecamp: 'Card table & lists',
  },
  {
    label: 'Task IDs (e.g. NP-12)',
    tide: true,
    linear: true,
    asana: false,
    clickup: 'Paid add-on',
    basecamp: false,
  },
  {
    label: 'Built-in OAuth 2.1 MCP server',
    tide: true,
    linear: true,
    asana: 'Beta',
    clickup: false,
    basecamp: false,
  },
  {
    label: 'Built-in project calls',
    tide: true,
    linear: false,
    asana: false,
    clickup: false,
    basecamp: false,
  },
];

function RenderCell({ value, highlight = false }: Readonly<{ value: Cell; highlight?: boolean }>) {
  if (value === true) {
    return (
      <span className='inline-flex items-center justify-center'>
        <Check className={`size-4 ${highlight ? 'text-primary' : 'text-foreground'}`} aria-label='Yes' />
      </span>
    );
  }
  if (value === false) {
    return (
      <span className='inline-flex items-center justify-center'>
        <Minus className='size-4 text-muted-foreground/50' aria-label='No' />
      </span>
    );
  }
  return <span className={highlight ? 'font-semibold text-foreground' : 'text-muted-foreground'}>{value}</span>;
}

const TRADEOFFS = [
  {
    title: 'Choose Linear if…',
    body: 'You are a pure engineering org living inside GitHub PR automation, cycles and SLAs with zero external client collaboration.',
  },
  {
    title: 'Choose Asana or ClickUp if…',
    body: 'You are a large enterprise that needs complex multi-department portfolios, custom CRM fields and dedicated procurement teams.',
  },
  {
    title: 'Choose Tide if…',
    body: 'You are a studio, agency or nimble product team that wants fast views, built-in client portals and AI MCP support for one predictable flat price.',
  },
];

export default function ComparePage() {
  return (
    <>
      <section className='mx-auto max-w-6xl px-4 pb-12 pt-14 sm:px-6 sm:pt-20'>
        <p className='text-xs font-semibold uppercase tracking-wider text-primary'>Compare</p>
        <h1 className='font-display mt-3 max-w-[18ch] text-4xl font-bold tracking-[-0.035em] sm:text-6xl'>
          Why small studios switch to Tide.
        </h1>
        <p className='mt-5 max-w-[62ch] text-lg leading-relaxed text-muted-foreground'>
          Per-seat project tools punish you every time you hire a designer, invite a contractor or onboard a client.
          Tide gives your whole workspace flat monthly pricing with client collaboration built in.
        </p>
      </section>

      {/* Calculator */}
      <section className='mx-auto max-w-6xl px-4 pb-20 sm:px-6'>
        <CostCalculator />
      </section>

      {/* Matrix */}
      <section className='border-t bg-mist py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='max-w-2xl space-y-2'>
            <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>
              Feature and pricing comparison
            </h2>
            <p className='text-sm text-mist-foreground'>
              Publicly listed monthly starting rates for paid tiers, compared side by side.
            </p>
          </div>

          <div className='mt-10 overflow-x-auto rounded-2xl border bg-background'>
            <table className='w-full min-w-[680px] border-collapse text-left text-sm'>
              <thead>
                <tr className='border-b bg-muted/40'>
                  <th className='px-4 py-3.5 font-semibold'>Capability</th>
                  <th className='bg-primary/5 px-4 py-3.5 font-semibold text-primary'>Tide</th>
                  <th className='px-4 py-3.5 font-medium text-muted-foreground'>Linear</th>
                  <th className='px-4 py-3.5 font-medium text-muted-foreground'>Asana</th>
                  <th className='px-4 py-3.5 font-medium text-muted-foreground'>ClickUp</th>
                  <th className='px-4 py-3.5 font-medium text-muted-foreground'>Basecamp</th>
                </tr>
              </thead>
              <tbody className='divide-y'>
                {ROWS.map((row) => (
                  <tr key={row.label}>
                    <td className='px-4 py-3.5 font-medium'>{row.label}</td>
                    <td className='bg-primary/5 px-4 py-3.5'>
                      <RenderCell value={row.tide} highlight />
                    </td>
                    <td className='px-4 py-3.5'>
                      <RenderCell value={row.linear} />
                    </td>
                    <td className='px-4 py-3.5'>
                      <RenderCell value={row.asana} />
                    </td>
                    <td className='px-4 py-3.5'>
                      <RenderCell value={row.clickup} />
                    </td>
                    <td className='px-4 py-3.5'>
                      <RenderCell value={row.basecamp} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Honest trade-offs */}
      <section className='border-t py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>
            Honest fit guide
          </h2>
          <div className='mt-10 grid gap-6 md:grid-cols-3'>
            {TRADEOFFS.map((item) => (
              <div key={item.title} className='rounded-xl border bg-card p-6'>
                <h3 className='font-semibold'>{item.title}</h3>
                <p className='mt-2 text-sm leading-relaxed text-muted-foreground'>{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className='border-t bg-mist'>
        <div className='mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center md:justify-between'>
          <h2 className='font-display max-w-[24ch] text-3xl font-bold tracking-[-0.03em]'>
            Try Tide free for 14 days, no card required.
          </h2>
          <div className='flex flex-wrap gap-3'>
            <Button asChild size='lg'>
              <Link href='/register'>Start free trial</Link>
            </Button>
            <Button asChild size='lg' variant='outline'>
              <Link href='/pricing'>View pricing</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
