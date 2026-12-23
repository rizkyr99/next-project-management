import { Button } from '@/components/ui/button';
import { Bot, CheckCircle2, KeyRound, Layers, Lock, ShieldCheck, Terminal, Zap } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Tide MCP for AI Agents',
  description:
    'Connect Claude, Gemini, Cursor or Antigravity directly to your Tide workspaces via Tide’s built-in OAuth 2.1 Remote MCP server.',
  alternates: { canonical: '/mcp' },
};

const TOOLS = [
  { name: 'list_workspaces', desc: 'Discover workspaces the signed-in user belongs to.' },
  { name: 'list_projects', desc: 'Browse active projects with their keys (like NP, WEB) and statuses.' },
  { name: 'get_project', desc: 'Inspect a project’s columns, members, labels and deadlines.' },
  { name: 'list_tasks', desc: 'Filter tasks by status, priority, assignee, label or text.' },
  { name: 'get_task', desc: 'Read a task’s full description, checklist, comments and identifier.' },
  { name: 'create_task', desc: 'Create a single task with priority, dates, labels and assignees.' },
  { name: 'bulk_create_tasks', desc: 'Import a full sprint plan or roadmap into a project in one call.' },
  { name: 'update_task', desc: 'Move columns, change priority, update dates or edit descriptions.' },
  { name: 'add_comment', desc: 'Post status updates or implementation notes directly on a task.' },
  { name: 'manage_checklist', desc: 'Add, toggle or clean up checklist items as work ships.' },
];

const EXAMPLES = [
  {
    prompt: '“Import our 7-week launch roadmap into NeatPost with priorities, start dates, and checklists.”',
    calls: 'list_projects → bulk_create_tasks → manage_checklist',
    outcome: 'Creates NP-1 through NP-12 across Backlog, In Progress, and Launch columns in seconds.',
  },
  {
    prompt: '“What high-priority tasks are overdue this week across all Rakit Works projects?”',
    calls: 'list_projects → list_tasks',
    outcome: 'Returns a clean summary with task IDs (NP-4, GC-2), owners and due dates.',
  },
  {
    prompt: '“Mark NP-7 as Done, check off the webhook verification step, and leave a PR summary comment.”',
    calls: 'get_task → manage_checklist → update_task → add_comment',
    outcome: 'Updates the board and audit trail without ever leaving your editor.',
  },
];

const CLIENTS = ['Claude Desktop & Claude Code', 'Gemini CLI', 'Cursor', 'Antigravity', 'Any Streamable HTTP MCP client'];

const SECURITY_POINTS = [
  {
    icon: KeyRound,
    title: 'OAuth 2.1 with PKCE (no static API keys)',
    body: 'Agents sign in through Tide’s standard browser consent screen and receive scoped, expiring OAuth tokens.',
  },
  {
    icon: ShieldCheck,
    title: 'Your exact workspace permissions',
    body: 'Every MCP tool checks real workspace membership and roles. Clients and non-members can never cross tenant boundaries.',
  },
  {
    icon: Lock,
    title: 'Internal-task and guest aware',
    body: 'Guest accounts stay read-only and never see internal tasks, private comments or other clients’ projects.',
  },
  {
    icon: Zap,
    title: 'Zero setup infrastructure',
    body: 'Hosted right on Tide at /api/mcp over Streamable HTTP with RFC 9728 OAuth discovery built in.',
  },
];

export default function McpPage() {
  return (
    <>
      <section className='mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20'>
        <span className='inline-flex items-center gap-1.5 rounded-full border bg-muted/60 px-3 py-1 text-xs font-medium text-foreground'>
          <Bot className='size-3.5 text-primary' aria-hidden />
          OAuth 2.1 Remote MCP Server
        </span>
        <h1 className='font-display mt-4 max-w-[18ch] text-4xl font-bold tracking-[-0.035em] sm:text-6xl'>
          Your AI agents, natively connected to Tide.
        </h1>
        <p className='mt-5 max-w-[60ch] text-lg leading-relaxed text-muted-foreground'>
          Point Claude, Gemini, Cursor or Antigravity at Tide’s built-in MCP endpoint. Turn specs into structured
          project boards, check off subtasks as you code, and query sprint status directly from your editor.
        </p>
        <div className='mt-8 flex flex-wrap items-center gap-3'>
          <Button asChild size='lg'>
            <Link href='/register'>Start free trial</Link>
          </Button>
          <Button asChild size='lg' variant='outline'>
            <Link href='/features'>See all features</Link>
          </Button>
        </div>
        <div className='mt-8 flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
          <span className='font-medium text-foreground'>Works with:</span>
          {CLIENTS.map((c) => (
            <span key={c} className='rounded-md border bg-card px-2.5 py-1'>
              {c}
            </span>
          ))}
        </div>
      </section>

      {/* Setup snippet */}
      <section className='border-t bg-mist py-20 sm:py-24'>
        <div className='mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.15fr]'>
          <div className='space-y-4'>
            <p className='text-xs font-semibold uppercase tracking-wider text-primary'>Connect in 30 seconds</p>
            <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>
              One URL. Standard OAuth login. Done.
            </h2>
            <p className='leading-relaxed text-mist-foreground'>
              Because Tide implements OAuth 2.1 Protected Resource discovery, modern MCP clients automatically open
              your browser to sign in and authorize access. No manual secret tokens to paste into config files.
            </p>
            <ul className='space-y-2 pt-2 text-sm text-mist-foreground'>
              <li className='flex items-center gap-2'>
                <CheckCircle2 className='size-4 shrink-0 text-primary' aria-hidden />
                Included on every Tide plan, including Free
              </li>
              <li className='flex items-center gap-2'>
                <CheckCircle2 className='size-4 shrink-0 text-primary' aria-hidden />
                Works with human-readable task IDs like NP-1 and GC-4
              </li>
              <li className='flex items-center gap-2'>
                <CheckCircle2 className='size-4 shrink-0 text-primary' aria-hidden />
                Instant updates reflected live on your team’s board
              </li>
            </ul>
          </div>

          <div className='overflow-hidden rounded-xl border bg-zinc-950 text-zinc-100 shadow-lg'>
            <div className='flex items-center gap-2 border-b border-zinc-800 px-4 py-2.5 text-xs text-zinc-400'>
              <Terminal className='size-3.5' aria-hidden />
              <span>MCP client configuration</span>
            </div>
            <pre className='overflow-x-auto p-5 font-mono text-xs leading-relaxed text-zinc-200 sm:text-sm'>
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

      {/* Real workflows */}
      <section className='border-t py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='max-w-2xl space-y-3'>
            <p className='text-xs font-semibold uppercase tracking-wider text-primary'>Real workflows</p>
            <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>
              What you can ask your agent to do
            </h2>
          </div>
          <div className='mt-10 grid gap-6 md:grid-cols-3'>
            {EXAMPLES.map((ex) => (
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

      {/* 10 tools */}
      <section className='border-t bg-mist py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary'>
            <Layers className='size-4' aria-hidden />
            <span>10 built-in tools</span>
          </div>
          <h2 className='font-display mt-2 text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>
            Full project lifecycle over Streamable HTTP
          </h2>
          <div className='mt-10 grid gap-4 sm:grid-cols-2'>
            {TOOLS.map((t) => (
              <div key={t.name} className='rounded-xl border bg-background p-4'>
                <code className='rounded bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground'>
                  {t.name}
                </code>
                <p className='mt-2 text-sm text-muted-foreground'>{t.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Security */}
      <section className='border-t py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='max-w-2xl space-y-3'>
            <p className='text-xs font-semibold uppercase tracking-wider text-primary'>Security model</p>
            <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>
              Built for real multi-tenant teams
            </h2>
          </div>
          <ul className='mt-10 grid gap-8 sm:grid-cols-2'>
            {SECURITY_POINTS.map(({ icon: Icon, title, body }) => (
              <li key={title} className='flex gap-4'>
                <Icon className='mt-0.5 size-5 shrink-0 text-primary' aria-hidden />
                <div className='space-y-1'>
                  <h3 className='font-semibold'>{title}</h3>
                  <p className='text-sm leading-relaxed text-muted-foreground'>{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className='border-t bg-mist'>
        <div className='mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center md:justify-between'>
          <h2 className='font-display max-w-[24ch] text-3xl font-bold tracking-[-0.03em]'>
            Give your AI tools a real project tracker.
          </h2>
          <Button asChild size='lg'>
            <Link href='/register'>Start your free trial</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
