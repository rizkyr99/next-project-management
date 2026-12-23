import { Button } from '@/components/ui/button';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Changelog',
  description: 'Recent updates, improvements and new capabilities shipped in Tide.',
  alternates: { canonical: '/changelog' },
};

const RELEASES = [
  {
    date: 'December 2026',
    tag: 'Billing',
    title: 'Flat workspace pricing with Polar and multi-currency support',
    summary:
      'Replaced per-seat billing with predictable flat monthly workspace plans: Free ($0), Pro ($9/month flat for up to 8 members) and Studio ($19/month flat for unlimited members and client portals), powered by Polar with localized currency support.',
    highlights: [
      'No more surprise charges when inviting or removing teammates',
      'Instant Pro to Studio upgrades with clear confirmation and immediate proration',
      'Self-serve billing portal for payment methods, invoices and cancellations',
    ],
  },
  {
    date: 'December 2026',
    tag: 'UI Polish',
    title: 'Cleaner 2-band project header and compact Filters popover',
    summary:
      'Redesigned the project page header into two breathable bands with flat view tabs, a project key badge, and a Linear-style Filters popover with removable active filter chips.',
    highlights: [
      'More vertical breathing room between project identity and the view toolbar',
      'Active filters stay visible as dismissible chips even when the popover is closed',
      'Improved sidebar truncation for long project names with hover tooltips',
    ],
  },
  {
    date: 'December 2026',
    tag: 'Productivity',
    title: 'Per-project human-readable task identifiers (NP-1, WEB-4)',
    summary:
      'Every project now has an automatic uppercase key and every task gets a sequential number so teammates and AI agents can reference exact work items effortlessly.',
    highlights: [
      'Click-to-copy task IDs across Board, List, Table, Timeline and the task detail sheet',
      'Instant lookup by task ID inside ⌘K global search and project filters',
      'Included automatically in MCP tool responses',
    ],
  },
  {
    date: 'December 2026',
    tag: 'AI & Integrations',
    title: 'Built-in OAuth 2.1 Remote MCP server',
    summary:
      'Connect Claude, Gemini, Cursor or Antigravity directly to Tide over Streamable HTTP (/api/mcp) with standard OAuth 2.1 login and 10 scoped project management tools.',
    highlights: [
      'Zero static API keys: standard browser OAuth login with PKCE and consent',
      'Bulk import entire sprint plans, update statuses, post comments and toggle checklists',
      'Enforces real workspace membership, roles and guest permissions on every call',
    ],
  },
  {
    date: 'December 2026',
    tag: 'Views',
    title: 'Timeline (Gantt) view',
    summary:
      'Added a fifth project view alongside Board, List, Table and Calendar so teams can visualize start dates, durations and upcoming deadlines across multi-week schedules.',
    highlights: [
      'Shares the exact same URL filters and saved views as every other layout',
      'Highlights overdue work and active schedules at a glance',
    ],
  },
  {
    date: 'November 2026',
    tag: 'Clients',
    title: 'Client portal, approvals, read-only share links and workload',
    summary:
      'Shipped Tide’s studio workflow: invite free client guests to specific projects, keep comments and files internal until shared, request one-click sign-offs, and review team workload week by week.',
    highlights: [
      'Internal-by-default comments, attachments and tasks',
      'Branded client emails sent in your studio’s name',
      'Read-only share links for stakeholders who do not need an account',
    ],
  },
];

export default function ChangelogPage() {
  return (
    <div className='mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-24'>
      <p className='text-xs font-semibold uppercase tracking-wider text-primary'>Changelog</p>
      <h1 className='font-display mt-3 text-4xl font-bold tracking-[-0.035em] sm:text-5xl'>
        What’s new in Tide
      </h1>
      <p className='mt-4 max-w-[58ch] text-lg text-muted-foreground'>
        Product updates, workflow improvements and new integrations shipped for studios and small teams.
      </p>

      <ol className='mt-14 space-y-12 border-l pl-6 sm:pl-8'>
        {RELEASES.map((rel) => (
          <li key={rel.title} className='relative'>
            <span
              aria-hidden
              className='absolute -left-[31px] top-1.5 size-3 rounded-full border-2 border-primary bg-background sm:-left-[39px]'
            />
            <div className='flex flex-wrap items-center gap-2 text-xs'>
              <time className='font-medium text-muted-foreground'>{rel.date}</time>
              <span className='rounded-full bg-primary/10 px-2.5 py-0.5 font-medium text-primary'>{rel.tag}</span>
            </div>
            <h2 className='font-display mt-2 text-2xl font-bold tracking-tight'>{rel.title}</h2>
            <p className='mt-2.5 leading-relaxed text-muted-foreground'>{rel.summary}</p>
            <ul className='mt-4 space-y-1.5 text-sm text-muted-foreground'>
              {rel.highlights.map((h) => (
                <li key={h} className='flex gap-2'>
                  <span className='text-primary' aria-hidden>
                    •
                  </span>
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      <div className='mt-16 flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-mist p-6 sm:p-8'>
        <div>
          <h2 className='font-display text-xl font-bold tracking-tight'>Ready to try the latest Tide?</h2>
          <p className='mt-1 text-sm text-mist-foreground'>Start a 14-day free trial with no card required.</p>
        </div>
        <Button asChild>
          <Link href='/register'>Start free trial</Link>
        </Button>
      </div>
    </div>
  );
}
