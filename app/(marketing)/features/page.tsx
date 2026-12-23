import { Button } from '@/components/ui/button';
import { PLAN_DETAILS, TRIAL_DAYS } from '@/lib/plans';
import clientApproval from '@/public/marketing/client-approval.webp';
import clientBoard from '@/public/marketing/client-board.webp';
import overview from '@/public/marketing/overview.webp';
import {
  ArrowRight,
  Bot,
  CalendarDays,
  ChartGantt,
  CheckCircle2,
  CopyPlus,
  Filter,
  Hash,
  Kanban,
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
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Features',
  description:
    'Five project views, built-in client portals and approvals, task identifiers, team calls, and an OAuth 2.1 MCP server for AI agents.',
  alternates: { canonical: '/features' },
};

const VIEWS = [
  {
    icon: Kanban,
    title: 'Board view',
    body: 'Drag cards across custom columns with priorities, labels, checklists, assignees and approval badges.',
  },
  {
    icon: List,
    title: 'List view',
    body: 'Scan tasks quickly, sort by title, priority or due date, and bulk edit status or assignees.',
  },
  {
    icon: Table,
    title: 'Table view',
    body: 'Spreadsheet-style density for reviewing schedules, owners, start dates and deadlines side by side.',
  },
  {
    icon: CalendarDays,
    title: 'Calendar view',
    body: 'See upcoming deliverables across the month and drag tasks onto new dates to reschedule instantly.',
  },
  {
    icon: ChartGantt,
    title: 'Timeline view',
    body: 'Plan multi-week projects with start-to-due bars so dependencies, overlaps and launch dates stay clear.',
  },
  {
    icon: Filter,
    title: 'Saved views and filters',
    body: 'Filter by assignee, priority, due window, label or approval state, then save any setup as a reusable view.',
  },
];

const CLIENT_FEATURES = [
  {
    icon: Users,
    title: 'Free client guests',
    body: 'Invite clients to only the projects that are theirs. Guests never count toward your workspace limit.',
  },
  {
    icon: MessageSquareLock,
    title: 'Internal by default',
    body: 'Comments, files and internal tasks stay private to your team until you explicitly share them with the client.',
  },
  {
    icon: CheckCircle2,
    title: 'One-click approvals',
    body: 'Send a task for client sign-off with a note. Clients approve or request changes in one click, with full history.',
  },
  {
    icon: Link2,
    title: 'Read-only share links',
    body: 'Share a clean live board link with stakeholders who do not want another login. Revoke or rotate anytime.',
  },
  {
    icon: Mail,
    title: 'Studio-branded emails',
    body: 'Invites, approval requests and updates arrive from your studio name via Tide, written clearly for clients.',
  },
  {
    icon: Lock,
    title: 'Strict workspace isolation',
    body: 'Clients never see your other clients, internal workspaces, team settings or private activity logs.',
  },
];

const TEAM_FEATURES = [
  {
    icon: Hash,
    title: 'Per-project task IDs',
    body: 'Every task gets a clean identifier like NP-12 or WEB-4 that you can copy in one click and search with ⌘K.',
  },
  {
    icon: Users,
    title: 'Weekly workload view',
    body: 'Spot overloaded teammates week by week across every project before assigning more work.',
  },
  {
    icon: PhoneCall,
    title: 'Built-in project calls',
    body: 'Start a quick audio or video call right from a project header without switching to another meeting app.',
  },
  {
    icon: CopyPlus,
    title: 'Reusable templates',
    body: 'Launch new client jobs from built-in or saved project templates with columns, checklists and offset dates.',
  },
  {
    icon: Paperclip,
    title: 'Files right on the task',
    body: 'Upload briefs, mockups and deliverables up to 100 MB each, with private storage and per-file client visibility.',
  },
  {
    icon: Search,
    title: 'Instant ⌘K search',
    body: 'Jump straight to any task ID, title, project or comment from anywhere in your workspace.',
  },
];

export default function FeaturesPage() {
  return (
    <>
      <section className='mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20'>
        <p className='text-xs font-semibold uppercase tracking-wider text-primary'>Features</p>
        <h1 className='font-display mt-3 max-w-[18ch] text-4xl font-bold tracking-[-0.035em] sm:text-6xl'>
          Everything your studio needs to ship, in one calm workspace.
        </h1>
        <p className='mt-5 max-w-[60ch] text-lg leading-relaxed text-muted-foreground'>
          Tide replaces scattered boards, client email chains and clunky spreadsheets with five fast project views,
          built-in client approvals, and native AI agent support via MCP.
        </p>
        <div className='mt-8 flex flex-wrap items-center gap-3'>
          <Button asChild size='lg'>
            <Link href='/register'>Start {TRIAL_DAYS}-day free trial</Link>
          </Button>
          <Button asChild size='lg' variant='outline'>
            <Link href='/pricing'>See flat pricing (from ${PLAN_DETAILS.pro.priceMonthly}/mo)</Link>
          </Button>
        </div>
      </section>

      {/* 5 Views */}
      <section className='border-t bg-mist py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='max-w-2xl space-y-3'>
            <p className='text-xs font-semibold uppercase tracking-wider text-primary'>Project views</p>
            <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>
              Five ways to see the exact same work
            </h2>
            <p className='text-mist-foreground'>
              Switch between Board, List, Table, Calendar and Timeline in one click without losing your active filters
              or URL state.
            </p>
          </div>
          <ul className='mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3'>
            {VIEWS.map(({ icon: Icon, title, body }) => (
              <li key={title} className='rounded-xl border bg-background p-6'>
                <Icon className='size-5 text-primary' aria-hidden />
                <h3 className='mt-3 font-semibold'>{title}</h3>
                <p className='mt-1.5 text-sm leading-relaxed text-muted-foreground'>{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Client Collaboration */}
      <section className='border-t py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='grid items-center gap-12 lg:grid-cols-[1.1fr_1fr]'>
            <div className='space-y-4'>
              <p className='text-xs font-semibold uppercase tracking-wider text-primary'>Client collaboration</p>
              <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>
                Keep clients in the loop without exposing your internal mess
              </h2>
              <p className='leading-relaxed text-muted-foreground'>
                Most project tools make you choose between keeping clients out completely or paying full seat prices
                for them. Tide gives every client a clean, scoped view of their own projects for free.
              </p>
            </div>
            <div className='grid gap-4 sm:grid-cols-2'>
              <Image
                src={clientBoard}
                alt='Client view of a shared Tide project board.'
                className='h-auto w-full rounded-xl border bg-card shadow-sm'
              />
              <Image
                src={clientApproval}
                alt='One-click client approval card with Approve and Request changes actions.'
                className='h-auto w-full rounded-xl border bg-card shadow-sm'
              />
            </div>
          </div>

          <ul className='mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3'>
            {CLIENT_FEATURES.map(({ icon: Icon, title, body }) => (
              <li key={title} className='space-y-2'>
                <Icon className='size-5 text-primary' aria-hidden />
                <h3 className='font-semibold'>{title}</h3>
                <p className='text-sm leading-relaxed text-muted-foreground'>{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Studio overview + Team execution */}
      <section className='border-t bg-mist py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='grid items-center gap-12 lg:grid-cols-[1fr_1.1fr]'>
            <Image
              src={overview}
              alt='Tide workspace overview showing upcoming deadlines, project health and pending client approvals.'
              className='h-auto w-full rounded-xl border bg-card shadow-sm'
            />
            <div className='space-y-4'>
              <p className='text-xs font-semibold uppercase tracking-wider text-primary'>Daily execution</p>
              <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>
                Fast details that add up every day
              </h2>
              <p className='leading-relaxed text-mist-foreground'>
                From human-readable task IDs and instant keyboard search to built-in project calls, Tide stays fast and
                uncluttered even across dozens of active projects.
              </p>
            </div>
          </div>

          <ul className='mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3'>
            {TEAM_FEATURES.map(({ icon: Icon, title, body }) => (
              <li key={title} className='rounded-xl border bg-background p-6'>
                <Icon className='size-5 text-primary' aria-hidden />
                <h3 className='mt-3 font-semibold'>{title}</h3>
                <p className='mt-1.5 text-sm leading-relaxed text-muted-foreground'>{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* MCP spotlight */}
      <section className='border-t py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='flex flex-col items-start justify-between gap-8 rounded-2xl border bg-card p-8 sm:p-10 md:flex-row md:items-center'>
            <div className='max-w-2xl space-y-3'>
              <span className='inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary'>
                <Bot className='size-3.5' aria-hidden />
                Built-in OAuth 2.1 MCP server
              </span>
              <h2 className='font-display text-2xl font-bold tracking-[-0.025em] sm:text-3xl'>
                Let Claude, Gemini, Cursor or Antigravity manage tasks directly
              </h2>
              <p className='text-sm leading-relaxed text-muted-foreground'>
                Connect any MCP-compatible AI coding agent to Tide using standard OAuth 2.1 login. No static API keys
                to copy around, and your exact workspace permissions apply automatically.
              </p>
            </div>
            <Button asChild size='lg' className='shrink-0'>
              <Link href='/mcp'>
                Explore Tide MCP
                <ArrowRight className='size-4' />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
