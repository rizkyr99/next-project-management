import { BASECAMP_USD, idrShort, PER_SEAT_USD, PRICES_CHECKED, usd } from '@/lib/competitor-prices';
import { PLAN_DETAILS, TRIAL_DAYS, type PlanName } from '@/lib/plans';
import type { Locale } from './locale';

const PRO = PLAN_DETAILS.pro;
const STUDIO = PLAN_DETAILS.studio;
/** The Compare table's example team. */
const TEAM = 8;

export type CompareCell = true | false | string;

export interface MarketingCopy {
  nav: {
    features: string;
    mcp: string;
    compare: string;
    pricing: string;
    changelog: string;
    login: string;
    startTrial: string;
    homeAria: string;
    menu: string;
  };
  footer: {
    tagline: string;
    builtBy: string;
    rights: string;
    productHeading: string;
    resourcesHeading: string;
    mcpLabel: string;
    help: string;
    privacy: string;
    terms: string;
    login: string;
  };
  pricingTable: {
    includedInFree: string[];
    everythingInFree: string;
    everythingInPro: string;
    forever: string;
    perWorkspaceMonth: string;
    clientsJoinFree: string;
    signUpFree: string;
    tryFree: (planName: string) => string;
    memberLimit: (max: number | null) => string;
    storageLimit: (formattedBytes: string) => string;
    taglines: Record<PlanName, string>;
    proFeatures: string[];
    studioFeatures: string[];
  };
  calculator: {
    eyebrow: string;
    title: string;
    subtitle: string;
    teamMembersLabel: string;
    person: string;
    people: string;
    presetSuffix: string;
    includeClientPortal: string;
    tideSubtitle: string;
    perMonth: string;
    perYear: string;
    perSeatLabel: string;
    pricesNote: string;
    estimatedSavings: string;
    to: string;
    upTo: string;
    startTrial: string;
  };
  home: {
    newBadge: string;
    newBanner: string;
    seeUpdates: string;
    heroTitle: string;
    heroBody: string;
    startTrial: string;
    exploreFeatures: string;
    heroFootnote: string;
    storyHeading: string;
    storyIntro: string;
    /** The steps of a client job, in order: plan, work, sign-off, every project. */
    moments: {
      step: string;
      title: string;
      body: string[];
      /** Which plans include it. */
      plans: string;
      alt: string;
    }[];
    featuresHeading: string;
    seeAllFeatures: string;
    features: { title: string; body: string }[];
    mcpEyebrow: string;
    mcpTitle: string;
    mcpBody: string;
    mcpCta: string;
    pricingHeading: string;
    pricingSubtitle: string;
    compareLink: string;
    studioEyebrow: string;
    studioTitle: string;
    studioBody: string;
    studioLinkLabel: string;
    faqHeading: string;
    faq: { q: string; a: string }[];
    bottomTitle: string;
    bottomCta: string;
  };
  pricingPage: {
    title: string;
    subtitle: string;
    footnote: string;
    compareCta: string;
  };
  featuresPage: {
    eyebrow: string;
    title: string;
    subtitle: string;
    startTrial: string;
    seePricing: string;
    viewsEyebrow: string;
    viewsTitle: string;
    viewsSubtitle: string;
    views: { title: string; body: string }[];
    clientEyebrow: string;
    clientTitle: string;
    clientSubtitle: string;
    clientFeatures: { title: string; body: string }[];
    teamEyebrow: string;
    teamTitle: string;
    teamSubtitle: string;
    teamFeatures: { title: string; body: string }[];
    mcpBadge: string;
    mcpTitle: string;
    mcpBody: string;
    mcpCta: string;
  };
  mcpPage: {
    badge: string;
    title: string;
    subtitle: string;
    startTrial: string;
    seeFeatures: string;
    worksWith: string;
    clients: string[];
    setupEyebrow: string;
    setupTitle: string;
    setupBody: string;
    setupBullets: string[];
    configHeader: string;
    workflowsEyebrow: string;
    workflowsTitle: string;
    examples: { prompt: string; calls: string; outcome: string }[];
    toolsEyebrow: string;
    toolsTitle: string;
    tools: { name: string; desc: string }[];
    securityEyebrow: string;
    securityTitle: string;
    securityPoints: { title: string; body: string }[];
    bottomTitle: string;
    bottomCta: string;
  };
  comparePage: {
    eyebrow: string;
    title: string;
    subtitle: string;
    matrixTitle: string;
    matrixSubtitle: string;
    capabilityHeader: string;
    rows: {
      label: string;
      tide: CompareCell;
      linear: CompareCell;
      asana: CompareCell;
      clickup: CompareCell;
      basecamp: CompareCell;
    }[];
    yesLabel: string;
    noLabel: string;
    fitTitle: string;
    tradeoffs: { title: string; body: string }[];
    bottomTitle: string;
    startTrial: string;
    viewPricing: string;
  };
  changelogPage: {
    eyebrow: string;
    title: string;
    subtitle: string;
    releases: {
      date: string;
      tag: string;
      title: string;
      summary: string;
      highlights: string[];
    }[];
    bottomTitle: string;
    bottomSubtitle: string;
    bottomCta: string;
  };
}

export const MARKETING_COPY: Record<Locale, MarketingCopy> = {
  en: {
    nav: {
      features: 'Features',
      mcp: 'MCP',
      compare: 'Compare',
      pricing: 'Pricing',
      changelog: 'Changelog',
      login: 'Log in',
      startTrial: 'Start free trial',
      homeAria: 'Tide home',
      menu: 'Menu',
    },
    footer: {
      tagline: 'Project management for studios and agencies',
      builtBy: 'Built by',
      rights: 'All rights reserved.',
      productHeading: 'Product',
      resourcesHeading: 'Resources',
      mcpLabel: 'MCP & AI',
      help: 'Help',
      privacy: 'Privacy',
      terms: 'Terms',
      login: 'Log in',
    },
    pricingTable: {
      includedInFree: [
        'Unlimited projects and tasks',
        'Board, list, table and timeline views',
        'Labels, checklists, comments and @mentions',
        'Built-in templates and studio overview',
      ],
      everythingInFree: 'Everything in Free',
      everythingInPro: 'Everything in Pro',
      forever: 'forever',
      perWorkspaceMonth: 'per workspace, per month',
      clientsJoinFree: 'Clients join free. ',
      signUpFree: 'Sign up free',
      tryFree: (name) => `Try ${name} free for ${TRIAL_DAYS} days`,
      memberLimit: (max) => (max === null ? 'Unlimited team members' : `Up to ${max} team members`),
      storageLimit: (bytes) => `${bytes} of files per workspace`,
      taglines: {
        free: 'For a small team getting organised',
        pro: 'Flat monthly plan for small teams',
        studio: 'Flat monthly plan for client-facing studios',
      },
      proFeatures: [
        'Milestones: plan each project in phases',
        'Workspace timeline: every project on one roadmap',
        'Calendar view, with drag to reschedule',
        'Your own project templates',
        'Read-only share links',
      ],
      studioFeatures: [
        'Client guests on chosen projects, free of charge',
        'Client approvals',
        'Workload: who’s busy, week by week',
      ],
    },
    calculator: {
      eyebrow: 'Cost calculator',
      title: 'Skip the per-seat tax as your team grows',
      subtitle: 'Slide to your team size. Clients always join free on Studio and never add to your bill.',
      teamMembersLabel: 'Team members',
      person: 'person',
      people: 'people',
      presetSuffix: 'people',
      includeClientPortal: 'Include client guests, approvals and workload (Studio)',
      tideSubtitle: 'Flat monthly price for your entire workspace',
      perMonth: '/mo',
      perYear: '/year',
      perSeatLabel: '/seat',
      pricesNote: `Other tools: lowest paid plan, billed yearly, ${PRICES_CHECKED.en}.`,
      estimatedSavings: 'Estimated savings:',
      to: 'to',
      upTo: 'up to',
      startTrial: 'Start free trial',
    },
    home: {
      newBadge: 'New',
      newBanner: 'Milestones and a workspace timeline of every project',
      seeUpdates: 'See updates',
      heroTitle: 'Client work, without the email chains.',
      heroBody:
        'Tide is project management for small studios and agencies. Plan each job in phases, let clients follow along and sign off, and pay one flat monthly price with no per-seat fees.',
      startTrial: 'Start your free trial',
      exploreFeatures: 'Explore features',
      heroFootnote: `${TRIAL_DAYS} days of Studio, no card. Then flat workspace plans from $${PRO.priceMonthly}/month, or stay on Free.`,
      storyHeading: 'How a client job runs in Tide',
      storyIntro:
        'For web studios, design agencies and small product teams that deliver work to clients. No sprints to run: plan in phases, keep the board moving, and get the work signed off.',
      moments: [
        {
          step: 'Plan',
          title: 'Break the job into phases',
          body: [
            'Give each phase a milestone with a date, like “Design sign-off” or “Launch”, and put its tasks inside.',
            'The progress bar fills as tasks reach Done, so “are we on track?” has an answer before anyone asks.',
          ],
          plans: 'Pro and Studio',
          alt: 'The Acme website project in the Milestones view: Discovery, Design sign-off and Launch, each with its date, progress and tasks.',
        },
        {
          step: 'Work',
          title: 'Run the board, with the client in the room',
          body: [
            'Your team works the board. Invite the client as a guest, and they follow along on the projects that are theirs.',
            'They never see your other clients, your internal comments or the rest of your workspace.',
          ],
          plans: 'Boards on every plan, client guests on Studio',
          alt: 'What a client sees: only the Acme website project, with tasks in To Do, In Progress, Client review and Done, one awaiting their approval.',
        },
        {
          step: 'Sign off',
          title: 'Get a clear yes, not a reply-all',
          body: [
            'Ask for approval on a task with a short note. The client gets an email in your studio’s name and approves, or says what to change.',
            'The answer shows on the card, reaches whoever asked, and stays in the task’s history.',
          ],
          plans: 'Studio',
          alt: 'Maya Chen asked for approval on the Visual design task: “Homepage, About and Services are ready.” with Approve and Request changes buttons.',
        },
        {
          step: 'Look ahead',
          title: 'See every job on one timeline',
          body: [
            'All your active projects side by side, with their tasks, milestones and deadlines.',
            'Spot two launches landing in the same week before you promise a client a date.',
          ],
          plans: 'Pro and Studio',
          alt: 'The workspace timeline: Acme website, Globex rebrand and Initech content on one roadmap, with task bars, milestones and deadlines.',
        },
      ],
      featuresHeading: 'Built for the way studios work',
      seeAllFeatures: 'See all features',
      features: [
        {
          title: 'Internal until you share it',
          body: 'Comments, files and internal tasks stay private to your team. Share the ones meant for the client, one at a time.',
        },
        {
          title: 'Six views of every project',
          body: 'Switch between Board, List, Table, Calendar, Timeline and Milestones, and keep your filters and saved views as you go.',
        },
        {
          title: 'Task IDs and instant search',
          body: 'Every task gets a clean identifier like NP-12 you can copy in one click and find instantly with ⌘K across workspaces.',
        },
        {
          title: 'Every job from a template',
          body: 'Start a website build, brand identity or content calendar with columns, checklists and offset dates ready, or save your own.',
        },
        {
          title: 'A link for everyone else',
          body: 'Send a read-only link to the board for stakeholders who will not sign in. Turn it off or replace it whenever you like.',
        },
        {
          title: 'Calls, files and branded emails',
          body: 'Launch quick project calls from the header, attach files up to 100 MB, and email clients in your studio’s own name.',
        },
      ],
      mcpEyebrow: 'Built-in OAuth 2.1 MCP server',
      mcpTitle: 'Manage projects directly from Claude, Gemini, Cursor or Antigravity',
      mcpBody:
        'Connect your AI agents to Tide with standard OAuth login and 24 scoped tools to find your tasks, set up projects and milestones, update statuses, toggle checklists and comment on tasks like NP-12.',
      mcpCta: 'Explore Tide MCP',
      pricingHeading: 'Pricing',
      pricingSubtitle: `Start with ${TRIAL_DAYS} days of Studio, no card. Then stay on Free for a team of three, or choose a flat monthly plan from $${PRO.priceMonthly}/month with no per-seat fees.`,
      compareLink: 'Compare with per-seat tools',
      studioEyebrow: 'Built by Rakit Works',
      studioTitle: 'Made by a studio, for studios that ship.',
      studioBody:
        'Tide is built and used every day by Rakit Works to run our own products and client deliveries. We built it because we wanted a fast, calm tracker with client portals and AI MCP support, without paying per-seat taxes.',
      studioLinkLabel: 'Visit rakit.works',
      faqHeading: 'Questions',
      faq: [
        {
          q: 'What does my client see?',
          a: 'Only the projects you share with them. On those they see the board and the tasks, plus the comments and files you’ve shared and anything they’ve added themselves. They never see your other clients, your internal comments or the rest of your workspace.',
        },
        {
          q: 'Do I pay for my clients?',
          a: 'No. Paid plans are flat per workspace with no per-seat fees, and on Studio your clients join as guests on the projects you share with them for free.',
        },
        {
          q: 'How does the free trial work?',
          a: `A new workspace gets ${TRIAL_DAYS} days of Studio with no card. We email you before it ends. If you don’t upgrade, the workspace moves to Free: nothing is deleted, and clients you invited keep their access.`,
        },
        {
          q: 'Is there a free plan?',
          a: `Yes. Free covers a team of up to three with unlimited projects and tasks, boards, lists, tables, timelines, labels, checklists and the built-in templates. Pro ($${PRO.priceMonthly}/mo flat) adds up to 8 members, milestones, calendar view, a workspace timeline of every project, custom templates and read-only share links. Studio ($${STUDIO.priceMonthly}/mo flat) adds unlimited members, client guests, approvals and workload.`,
        },
        {
          q: 'What is a workspace?',
          a: 'A workspace is one team’s space: its members, projects and boards. Each workspace has its own plan, and you can have as many as you like.',
        },
        {
          q: 'Can I leave whenever I want?',
          a: 'Yes. Cancel your plan from your workspace’s Billing settings at any time, and delete your account from Account settings. Workspaces you share with others must be handed over first, so your team keeps its work.',
        },
      ],
      bottomTitle: 'Run your next client project in Tide.',
      bottomCta: 'Start your free trial',
    },
    pricingPage: {
      title: 'Pricing',
      subtitle: `Every new workspace starts with ${TRIAL_DAYS} days of Studio, no card needed. After that, stay on Free for a team of up to three, or pick a flat monthly workspace plan with no per-seat fees. The owner can upgrade or cancel from workspace settings whenever they like.`,
      footnote:
        'Prices are flat per workspace per month and are billed through Polar, with local currency options where available. Taxes may apply depending on where you are.',
      compareCta: 'Compare with per-seat tools',
    },
    featuresPage: {
      eyebrow: 'Features',
      title: 'Everything your studio needs to ship, in one calm workspace.',
      subtitle:
        'Tide replaces scattered boards, client email chains and clunky spreadsheets with six fast project views, milestones, built-in client approvals, and native AI agent support via MCP.',
      startTrial: `Start ${TRIAL_DAYS}-day free trial`,
      seePricing: `See flat pricing (from $${PRO.priceMonthly}/mo)`,
      viewsEyebrow: 'Project views',
      viewsTitle: 'Six views of the same work, plus the big picture',
      viewsSubtitle:
        'Switch between Board, List, Table, Calendar, Timeline and Milestones in one click without losing your active filters, then step back to see every project at once.',
      views: [
        {
          title: 'Board view',
          body: 'Drag cards across custom columns with priorities, labels, checklists, assignees and approval badges.',
        },
        {
          title: 'List view',
          body: 'Scan tasks quickly, sort by title, priority or due date, and bulk edit status or assignees.',
        },
        {
          title: 'Table view',
          body: 'Spreadsheet-style density for reviewing schedules, owners, start dates and deadlines side by side.',
        },
        {
          title: 'Calendar view',
          body: 'See upcoming deliverables across the month and drag tasks onto new dates to reschedule instantly.',
        },
        {
          title: 'Timeline view',
          body: 'Plan multi-week projects with start-to-due bars so dependencies, overlaps and launch dates stay clear.',
        },
        {
          title: 'Milestones',
          body: 'Group tasks into phases like “Design sign-off” or “Launch”, each with a date and a progress bar that fills as tasks reach Done.',
        },
        {
          title: 'Workspace timeline',
          body: 'Every active project on one roadmap, with its deadline and milestones, so you see clashes before you promise a client a date.',
        },
        {
          title: 'Saved views and filters',
          body: 'Filter by assignee, priority, due window, label, milestone or approval state, then save any setup as a reusable view.',
        },
        {
          title: 'Studio overview',
          body: 'Your workspace home shows what’s late or due this week across every project, which jobs are at risk and what’s waiting on clients.',
        },
      ],
      clientEyebrow: 'Client collaboration',
      clientTitle: 'Keep clients in the loop without exposing your internal mess',
      clientSubtitle:
        'Most project tools make you choose between keeping clients out completely or paying full seat prices for them. Tide gives every client a clean, scoped view of their own projects for free.',
      clientFeatures: [
        {
          title: 'Free client guests',
          body: 'Invite clients to only the projects that are theirs. Guests never count toward your workspace limit.',
        },
        {
          title: 'Internal by default',
          body: 'Comments, files and internal tasks stay private to your team until you explicitly share them with the client.',
        },
        {
          title: 'One-click approvals',
          body: 'Send a task for client sign-off with a note. Clients approve or request changes in one click, with full history.',
        },
        {
          title: 'Read-only share links',
          body: 'Share a clean live board link with stakeholders who do not want another login. Revoke or rotate anytime.',
        },
        {
          title: 'Studio-branded emails',
          body: 'Invites, approval requests and updates arrive from your studio name via Tide, written clearly for clients.',
        },
        {
          title: 'Strict workspace isolation',
          body: 'Clients never see your other clients, internal workspaces, team settings or private activity logs.',
        },
      ],
      teamEyebrow: 'Daily execution',
      teamTitle: 'Fast details that add up every day',
      teamSubtitle:
        'From human-readable task IDs and instant keyboard search to built-in project calls, Tide stays fast and uncluttered even across dozens of active projects.',
      teamFeatures: [
        {
          title: 'Per-project task IDs',
          body: 'Every task gets a clean identifier like NP-12 or WEB-4 that you can copy in one click and search with ⌘K.',
        },
        {
          title: 'Weekly workload view',
          body: 'Spot overloaded teammates week by week across every project before assigning more work.',
        },
        {
          title: 'Built-in project calls',
          body: 'Start a quick audio or video call right from a project header without switching to another meeting app.',
        },
        {
          title: 'Reusable templates',
          body: 'Launch new client jobs from built-in or saved project templates with columns, checklists and offset dates.',
        },
        {
          title: 'Files right on the task',
          body: 'Upload briefs, mockups and deliverables up to 100 MB each, with private storage and per-file client visibility.',
        },
        {
          title: 'Instant ⌘K search',
          body: 'Jump straight to any task ID, title, project or comment from anywhere in your workspace.',
        },
      ],
      mcpBadge: 'Built-in OAuth 2.1 MCP server',
      mcpTitle: 'Let Claude, Gemini, Cursor or Antigravity manage tasks directly',
      mcpBody:
        'Connect any MCP-compatible AI coding agent to Tide using standard OAuth 2.1 login. No static API keys to copy around, and your exact workspace permissions apply automatically.',
      mcpCta: 'Explore Tide MCP',
    },
    mcpPage: {
      badge: 'OAuth 2.1 Remote MCP Server',
      title: 'Your AI agents, natively connected to Tide.',
      subtitle:
        'Point Claude, Gemini, Cursor or Antigravity at Tide’s built-in MCP endpoint. Turn specs into structured project boards, check off subtasks as you code, and ask how each milestone is going directly from your editor.',
      startTrial: 'Start free trial',
      seeFeatures: 'See all features',
      worksWith: 'Works with:',
      clients: [
        'Claude Desktop & Claude Code',
        'Gemini CLI',
        'Cursor',
        'Antigravity',
        'Any Streamable HTTP MCP client',
      ],
      setupEyebrow: 'Connect in 30 seconds',
      setupTitle: 'One URL. Standard OAuth login. Done.',
      setupBody:
        'Because Tide implements OAuth 2.1 Protected Resource discovery, modern MCP clients automatically open your browser to sign in and authorize access. No manual secret tokens to paste into config files.',
      setupBullets: [
        'Included on every Tide plan, including Free',
        'Works with human-readable task IDs like NP-1 and GC-4',
        'Instant updates reflected live on your team’s board',
      ],
      configHeader: 'MCP client configuration',
      workflowsEyebrow: 'Real workflows',
      workflowsTitle: 'What you can ask your agent to do',
      examples: [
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
        {
          prompt: '“Set up Discovery, Design and Build milestones in GymCore with dates, and put the matching tasks in each.”',
          calls: 'manage_milestones → list_tasks → bulk_update_tasks',
          outcome: 'Creates three dated phases and fills them, so progress shows on the project and the workspace timeline.',
        },
      ],
      toolsEyebrow: '24 built-in tools',
      toolsTitle: 'Full project lifecycle over Streamable HTTP',
      tools: [
        { name: 'list_workspaces', desc: 'Discover workspaces the signed-in user belongs to.' },
        { name: 'list_projects', desc: 'Browse active projects with their keys (like NP, WEB) and statuses.' },
        { name: 'get_project', desc: 'Inspect a project’s columns, members, labels and deadlines.' },
        { name: 'list_tasks', desc: 'Filter tasks by status, priority, assignee, label or text.' },
        { name: 'get_task', desc: 'Read a task’s full description, checklist and comments, by ID or identifier like NP-12.' },
        { name: 'my_tasks', desc: 'See what’s assigned to you across projects: overdue, due today, this week.' },
        { name: 'search', desc: 'Find tasks, projects and comments across your workspaces.' },
        { name: 'create_task', desc: 'Create a single task with priority, dates, labels and assignees.' },
        { name: 'bulk_create_tasks', desc: 'Import a full project plan or roadmap into a project in one call.' },
        { name: 'update_task', desc: 'Move columns, change priority, dates, labels or descriptions.' },
        { name: 'add_comment', desc: 'Post status updates or implementation notes directly on a task.' },
        { name: 'manage_checklist', desc: 'Add, toggle or clean up checklist items as work ships.' },
        { name: 'complete_task', desc: 'Mark a task done, or reopen it, by identifier like NP-12.' },
        { name: 'delete_task', desc: 'Remove a task that is no longer needed.' },
        { name: 'manage_labels', desc: 'List, create, rename or delete workspace labels.' },
        { name: 'manage_milestones', desc: 'List milestones with progress, or add, re-date and delete them.' },
        { name: 'list_activity', desc: 'Read what changed recently in a task, project or workspace.' },
        { name: 'create_project', desc: 'Start a new project, empty or from a template.' },
        { name: 'list_templates', desc: 'See the built-in and saved project templates.' },
        { name: 'update_project', desc: 'Rename a project, set its client, deadline or health, or archive it.' },
        { name: 'manage_columns', desc: 'Add, rename, reorder or delete board columns.' },
        { name: 'move_task', desc: 'Move a task, with its history, to another project.' },
        { name: 'bulk_update_tasks', desc: 'Move, reprioritize, assign or label many tasks at once.' },
        { name: 'list_members', desc: 'See who is in a workspace, their roles, and what clients can see.' },
      ],
      securityEyebrow: 'Security model',
      securityTitle: 'Built for real multi-tenant teams',
      securityPoints: [
        {
          title: 'OAuth 2.1 with PKCE (no static API keys)',
          body: 'Connecting an agent opens Tide in your browser, where you see what it can do and choose Allow or Cancel. It then gets OAuth tokens that expire.',
        },
        {
          title: 'Your exact workspace permissions',
          body: 'Every MCP tool checks real workspace membership and roles. Clients and non-members can never cross tenant boundaries.',
        },
        {
          title: 'Internal-task and guest aware',
          body: 'Guest accounts stay read-only and never see internal tasks, private comments or other clients’ projects.',
        },
        {
          title: 'Zero setup infrastructure',
          body: 'Hosted right on Tide at /api/mcp over Streamable HTTP with RFC 9728 OAuth discovery built in.',
        },
      ],
      bottomTitle: 'Give your AI tools a real project tracker.',
      bottomCta: 'Start your free trial',
    },
    comparePage: {
      eyebrow: 'Compare',
      title: 'Why small studios switch to Tide.',
      subtitle:
        'Per-seat project tools cost more every time you hire a designer or bring in a contractor. Tide gives your whole workspace flat monthly pricing with client collaboration built in.',
      matrixTitle: 'Feature and pricing comparison',
      matrixSubtitle: `Based on each tool’s public pricing and help pages in ${PRICES_CHECKED.en}. Other tools’ prices are for the lowest paid plan that fits, billed yearly where offered.`,
      capabilityHeader: 'Capability',
      rows: [
        {
          label: 'Pricing model',
          tide: `Flat ($${PRO.priceMonthly} or $${STUDIO.priceMonthly}/mo)`,
          linear: `Per seat (${usd(PER_SEAT_USD.linear)}+/user)`,
          asana: `Per seat (${usd(PER_SEAT_USD.asana)}+/user)`,
          clickup: `Per seat (${usd(PER_SEAT_USD.clickup)}+/user)`,
          basecamp: `Flat, by size (${usd(BASECAMP_USD.lowest)} to ${usd(BASECAMP_USD.unlimited)}/mo)`,
        },
        {
          label: `${TEAM}-person team cost`,
          tide: `$${PRO.priceMonthly} to $${STUDIO.priceMonthly}/mo`,
          linear: `${usd(PER_SEAT_USD.linear * TEAM)}/mo`,
          asana: `${usd(PER_SEAT_USD.asana * TEAM)}/mo`,
          clickup: `${usd(PER_SEAT_USD.clickup * TEAM)}/mo`,
          basecamp: `${usd(BASECAMP_USD.tenPeople)}/mo`,
        },
        { label: 'Free client guests', tide: true, linear: 'Billed as members', asana: true, clickup: 'Limited seats', basecamp: 'Count as users' },
        { label: 'Internal vs. client-shared comments', tide: true, linear: false, asana: false, clickup: false, basecamp: 'Per item' },
        { label: 'One-click client approvals', tide: true, linear: false, asana: 'Higher tier', clickup: 'Via comments', basecamp: false },
        { label: 'Read-only share links (no login)', tide: true, linear: 'Documents only', asana: true, clickup: true, basecamp: 'Per item' },
        {
          label: 'Board, List, Table, Calendar, Timeline',
          tide: true,
          linear: 'Board, List, Timeline',
          asana: true,
          clickup: true,
          basecamp: 'Card table, lists, calendar',
        },
        { label: 'Milestones with progress', tide: true, linear: true, asana: true, clickup: true, basecamp: 'Calendar dates' },
        { label: 'Every project on one timeline', tide: true, linear: true, asana: 'Higher tier', clickup: true, basecamp: 'Lineup' },
        { label: 'Task IDs (e.g. NP-12)', tide: true, linear: true, asana: true, clickup: 'Higher tier', basecamp: false },
        { label: 'Official MCP server', tide: true, linear: true, asana: true, clickup: true, basecamp: true },
        { label: 'Built-in video calls', tide: true, linear: false, asana: false, clickup: true, basecamp: false },
      ],
      yesLabel: 'Yes',
      noLabel: 'No',
      fitTitle: 'Honest fit guide',
      tradeoffs: [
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
      ],
      bottomTitle: `Try Tide free for ${TRIAL_DAYS} days, no card required.`,
      startTrial: 'Start free trial',
      viewPricing: 'View pricing',
    },
    changelogPage: {
      eyebrow: 'Changelog',
      title: 'What’s new in Tide',
      subtitle: 'Product updates, workflow improvements and new integrations shipped by Rakit Works.',
      releases: [
        {
          date: 'December 2026',
          tag: 'AI & Integrations',
          title: 'MCP tools for milestones',
          summary:
            'AI agents can now list, create, re-date and delete milestones, put tasks in them one at a time or in bulk, and filter tasks by milestone.',
          highlights: [
            'New manage_milestones tool, bringing Tide MCP to 24 tools',
            'get_project shows each milestone’s progress',
            'Milestone changes made by agents appear in task history',
          ],
        },
        {
          date: 'December 2026',
          tag: 'Planning',
          title: 'Milestones',
          summary:
            'Plan a project in phases. Each milestone has a name, an optional date and a progress bar that fills as its tasks reach Done. Available on Pro and Studio.',
          highlights: [
            'A Milestones view next to Board, List, Table, Calendar and Timeline',
            'Pick a task’s milestone from its details, and filter any view by milestone',
            'Milestone markers on the project and workspace timelines',
          ],
        },
        {
          date: 'December 2026',
          tag: 'Planning',
          title: 'Workspace timeline',
          summary:
            'See every active project on one roadmap, with its tasks, deadline and milestones, so overlapping launches show up before you commit to a date. Available on Pro and Studio.',
          highlights: [
            'One row per project, with its span from first task to deadline',
            'Narrow it to one project, or filter by assignee, label or priority, and open any task from the chart',
          ],
        },
        {
          date: 'December 2026',
          tag: 'AI & Integrations',
          title: 'More MCP tools: find tasks fast, set up projects, move work in bulk',
          summary:
            'Agents can find your tasks, search across workspaces, open a task by its ID, create projects from templates, manage columns and labels, and update many tasks at once.',
          highlights: [
            'my_tasks, search and get_task by identifier like NP-12',
            'create_project, manage_columns, move_task and bulk_update_tasks',
            'list_activity and list_members to see what changed and who is on a project',
          ],
        },
        {
          date: 'December 2026',
          tag: 'Productivity',
          title: 'Tide opens the workspace you used last',
          summary:
            'Signing in now takes you back to the workspace you were last working in, instead of always the first one on your list.',
          highlights: ['Deleting a workspace takes you to one you still have, not to the create screen'],
        },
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
            'Connect Claude, Gemini, Cursor or Antigravity directly to Tide over Streamable HTTP (/api/mcp) with standard OAuth 2.1 login and 23 scoped project management tools.',
          highlights: [
            'Zero static API keys: standard browser OAuth login with PKCE and consent',
            'Bulk import entire project plans, update statuses, post comments and toggle checklists',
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
      ],
      bottomTitle: 'Ready to try the latest Tide?',
      bottomSubtitle: `Start a ${TRIAL_DAYS}-day free trial with no card required.`,
      bottomCta: 'Start free trial',
    },
  },

  id: {
    nav: {
      features: 'Fitur',
      mcp: 'MCP',
      compare: 'Perbandingan',
      pricing: 'Harga',
      changelog: 'Pembaruan',
      login: 'Masuk',
      startTrial: 'Coba gratis',
      homeAria: 'Beranda Tide',
      menu: 'Menu',
    },
    footer: {
      tagline: 'Manajemen proyek untuk studio dan agensi',
      builtBy: 'Dibuat oleh',
      rights: 'Hak cipta dilindungi.',
      productHeading: 'Produk',
      resourcesHeading: 'Sumber daya',
      mcpLabel: 'MCP & AI',
      help: 'Bantuan',
      privacy: 'Privasi',
      terms: 'Ketentuan',
      login: 'Masuk',
    },
    pricingTable: {
      includedInFree: [
        'Proyek dan tugas tanpa batas',
        'Tampilan Board, List, Table, dan Timeline',
        'Label, checklist, komentar, dan @mention',
        'Template bawaan dan ringkasan studio',
      ],
      everythingInFree: 'Semua fitur di Free',
      everythingInPro: 'Semua fitur di Pro',
      forever: 'selamanya',
      perWorkspaceMonth: 'per workspace, per bulan',
      clientsJoinFree: 'Klien bergabung gratis. ',
      signUpFree: 'Daftar gratis',
      tryFree: (name) => `Coba ${name} gratis ${TRIAL_DAYS} hari`,
      memberLimit: (max) => (max === null ? 'Anggota tim tanpa batas' : `Hingga ${max} anggota tim`),
      storageLimit: (bytes) => `${bytes} penyimpanan file per workspace`,
      taglines: {
        free: 'Untuk tim kecil yang mulai rapi bekerja',
        pro: 'Harga flat bulanan untuk tim kecil',
        studio: 'Harga flat bulanan untuk studio & agensi berklien',
      },
      proFeatures: [
        'Milestone: rencanakan proyek per fase',
        'Timeline workspace: semua proyek dalam satu roadmap',
        'Tampilan Kalender dengan drag-and-drop jadwal',
        'Template proyek buatan sendiri',
        'Tautan bagikan read-only (tanpa login)',
      ],
      studioFeatures: [
        'Tamu klien gratis di proyek pilihan Anda',
        'Persetujuan klien sekali klik',
        'Workload: pantau beban tim per minggu',
      ],
    },
    calculator: {
      eyebrow: 'Kalkulator biaya',
      title: 'Tanpa biaya per seat saat tim Anda berkembang',
      subtitle:
        'Geser sesuai jumlah tim Anda. Di paket Studio, klien selalu bergabung gratis dan tidak pernah menambah tagihan.',
      teamMembersLabel: 'Anggota tim',
      person: 'orang',
      people: 'orang',
      presetSuffix: 'orang',
      includeClientPortal: 'Sertakan portal klien, approval, dan workload (Studio)',
      tideSubtitle: 'Harga flat bulanan untuk seluruh workspace Anda',
      perMonth: '/bln',
      perYear: '/tahun',
      perSeatLabel: '/orang',
      pricesNote: `Aplikasi lain: paket berbayar termurah, ditagih tahunan, ${PRICES_CHECKED.id}. Kurs perkiraan.`,
      estimatedSavings: 'Estimasi penghematan:',
      to: 'hingga',
      upTo: 'hingga',
      startTrial: 'Mulai coba gratis',
    },
    home: {
      newBadge: 'Baru',
      newBanner: 'Milestone dan timeline workspace untuk semua proyek',
      seeUpdates: 'Lihat pembaruan',
      heroTitle: 'Kerja bareng klien, tanpa rantai email yang rumit.',
      heroBody:
        'Tide adalah manajemen proyek untuk studio kecil dan agensi. Rencanakan setiap proyek per fase, biarkan klien memantau dan menyetujui hasil kerja, dan bayar satu harga flat bulanan tanpa biaya per orang.',
      startTrial: 'Mulai coba gratis',
      exploreFeatures: 'Lihat semua fitur',
      heroFootnote: `${TRIAL_DAYS} hari coba Studio gratis tanpa kartu. Setelah itu harga flat mulai Rp ${PRO.priceMonthlyIdr.toLocaleString('id-ID')}/bulan, atau tetap di Free.`,
      storyHeading: 'Begini proyek klien berjalan di Tide',
      storyIntro:
        'Untuk studio web, agensi desain, dan tim produk kecil yang mengerjakan proyek klien. Tanpa sprint: rencanakan per fase, jalankan board, lalu dapatkan persetujuan klien.',
      moments: [
        {
          step: 'Rencanakan',
          title: 'Bagi proyek menjadi beberapa fase',
          body: [
            'Beri setiap fase sebuah milestone bertanggal, misalnya “Persetujuan desain” atau “Peluncuran”, lalu masukkan tugasnya.',
            'Bar progres terisi saat tugas mencapai Done, jadi pertanyaan “sudah sampai mana?” terjawab sebelum ditanyakan.',
          ],
          plans: 'Pro dan Studio',
          alt: 'Proyek website Acme di tampilan Milestone: Discovery, Design sign-off, dan Launch, masing-masing dengan tanggal, progres, dan tugasnya.',
        },
        {
          step: 'Kerjakan',
          title: 'Jalankan board bersama klien',
          body: [
            'Tim Anda bekerja di board. Undang klien sebagai tamu, dan mereka bisa mengikuti progres di proyek milik mereka.',
            'Mereka tidak akan pernah melihat klien lain, komentar internal, atau proyek lain di workspace Anda.',
          ],
          plans: 'Board di semua paket, tamu klien di Studio',
          alt: 'Tampilan klien di Tide: hanya proyek website Acme dengan kolom To Do, In Progress, Client review, dan Done.',
        },
        {
          step: 'Setujui',
          title: 'Dapatkan persetujuan yang jelas, tanpa balas-membalas email',
          body: [
            'Minta persetujuan langsung di tugas beserta catatan singkat. Klien menerima email atas nama studio Anda, lalu menyetujui atau menuliskan revisinya.',
            'Jawabannya tampil di kartu tugas, sampai ke orang yang meminta, dan tersimpan di riwayat tugas.',
          ],
          plans: 'Studio',
          alt: 'Kartu permintaan persetujuan klien di Tide dengan tombol Setujui dan Minta revisi.',
        },
        {
          step: 'Lihat ke depan',
          title: 'Semua proyek dalam satu timeline',
          body: [
            'Semua proyek aktif berdampingan, lengkap dengan tugas, milestone, dan tenggatnya.',
            'Lihat dua peluncuran yang jatuh di minggu yang sama sebelum Anda menjanjikan tanggal ke klien.',
          ],
          plans: 'Pro dan Studio',
          alt: 'Timeline workspace: website Acme, rebrand Globex, dan konten Initech dalam satu roadmap, dengan bar tugas, milestone, dan tenggat.',
        },
      ],
      featuresHeading: 'Dirancang sesuai cara kerja studio',
      seeAllFeatures: 'Lihat semua fitur',
      features: [
        {
          title: 'Internal sampai Anda bagikan',
          body: 'Komentar, file, dan tugas internal tetap privat untuk tim Anda. Bagikan ke klien hanya saat sudah siap.',
        },
        {
          title: 'Enam tampilan untuk setiap proyek',
          body: 'Pindah antara Board, List, Table, Kalender, Timeline, dan Milestone tanpa kehilangan filter dan tampilan tersimpan.',
        },
        {
          title: 'ID tugas dan pencarian instan',
          body: 'Setiap tugas punya kode rapi seperti NP-12 yang bisa disalin sekali klik dan dicari cepat dengan ⌘K.',
        },
        {
          title: 'Mulai setiap proyek dari template',
          body: 'Buat proyek website, branding, atau kalender konten lengkap dengan kolom, checklist, dan jadwal otomatis.',
        },
        {
          title: 'Tautan read-only untuk stakeholder',
          body: 'Kirim tautan board langsung bagi stakeholder yang tidak ingin membuat akun. Nonaktifkan atau ganti kapan saja.',
        },
        {
          title: 'Panggilan, file, dan email berlabel studio',
          body: 'Mulai panggilan audio/video langsung dari proyek, unggah file hingga 100 MB, dan kirim email atas nama studio Anda.',
        },
      ],
      mcpEyebrow: 'Server MCP OAuth 2.1 bawaan',
      mcpTitle: 'Kelola proyek langsung dari Claude, Gemini, Cursor, atau Antigravity',
      mcpBody:
        'Hubungkan agen AI Anda ke Tide lewat login OAuth standar dengan 24 tool terproteksi untuk mencari tugas Anda, menyiapkan proyek dan milestone, memperbarui status, mencentang checklist, dan mengomentari tugas seperti NP-12.',
      mcpCta: 'Pelajari Tide MCP',
      pricingHeading: 'Harga',
      pricingSubtitle: `Mulai dengan ${TRIAL_DAYS} hari coba Studio gratis tanpa kartu. Setelah itu tetap di Free untuk tim hingga 3 orang, atau pilih paket flat mulai Rp ${PRO.priceMonthlyIdr.toLocaleString('id-ID')}/bulan tanpa biaya per orang.`,
      compareLink: 'Bandingkan dengan aplikasi per seat',
      studioEyebrow: 'Dibuat oleh Rakit Works',
      studioTitle: 'Dibangun oleh studio, untuk studio yang aktif merilis karya.',
      studioBody:
        'Tide dibuat dan digunakan setiap hari oleh Rakit Works untuk menjalankan produk kami sendiri serta proyek klien. Kami membangunnya karena ingin pelacak proyek yang cepat dan tenang dengan portal klien dan dukungan AI MCP, tanpa biaya per orang yang membengkak.',
      studioLinkLabel: 'Kunjungi rakit.works',
      faqHeading: 'Pertanyaan umum',
      faq: [
        {
          q: 'Apa saja yang dilihat klien saya?',
          a: 'Hanya proyek yang Anda bagikan kepada mereka. Di proyek tersebut mereka melihat board, tugas, komentar, dan file yang Anda tandai terlihat oleh klien, serta masukan yang mereka tambahkan sendiri. Mereka tidak pernah melihat klien lain atau diskusi internal Anda.',
        },
        {
          q: 'Apakah saya harus membayar untuk klien?',
          a: 'Tidak. Paket berbayar Tide menggunakan harga flat per workspace tanpa biaya per orang, dan di paket Studio klien bergabung sebagai tamu secara gratis.',
        },
        {
          q: 'Bagaimana cara kerja masa coba gratis?',
          a: `Setiap workspace baru otomatis mendapatkan ${TRIAL_DAYS} hari Studio gratis tanpa kartu kredit. Kami mengirim pengingat sebelum berakhir. Jika tidak upgrade, workspace kembali ke Free tanpa ada data yang dihapus.`,
        },
        {
          q: 'Apakah ada paket gratis?',
          a: `Ya. Paket Free mencakup hingga 3 anggota tim dengan proyek dan tugas tanpa batas, Board, List, Table, Timeline, label, checklist, dan template bawaan. Paket Pro (Rp ${PRO.priceMonthlyIdr.toLocaleString('id-ID')}/bln flat) menambah hingga 8 anggota, milestone, Kalender, Timeline workspace untuk semua proyek, template kustom, dan tautan bagikan. Paket Studio (Rp ${STUDIO.priceMonthlyIdr.toLocaleString('id-ID')}/bln flat) membuka anggota tanpa batas, tamu klien, approval, dan Workload.`,
        },
        {
          q: 'Apa itu workspace?',
          a: 'Workspace adalah ruang kerja untuk satu tim beserta anggota, proyek, dan board di dalamnya. Setiap workspace memiliki paketnya sendiri.',
        },
        {
          q: 'Bisakah saya berhenti kapan saja?',
          a: 'Bisa. Batalkan langganan kapan saja lewat Pengaturan Billing workspace, atau hapus akun Anda dari Pengaturan Akun.',
        },
      ],
      bottomTitle: 'Jalankan proyek klien berikutnya dengan lebih tenang di Tide.',
      bottomCta: 'Mulai coba gratis',
    },
    pricingPage: {
      title: 'Harga',
      subtitle: `Setiap workspace baru dimulai dengan ${TRIAL_DAYS} hari coba Studio gratis tanpa kartu kredit. Setelah itu, tetap di Free untuk tim hingga 3 orang, atau pilih paket bulanan flat tanpa biaya per seat. Pemilik workspace bisa upgrade atau membatalkan kapan saja dari pengaturan.`,
      footnote:
        'Harga bersifat flat per workspace per bulan dan diproses melalui Polar dengan dukungan mata uang Rupiah (IDR) dan Dolar AS (USD). Pajak dapat berlaku sesuai lokasi Anda.',
      compareCta: 'Bandingkan dengan aplikasi per seat',
    },
    featuresPage: {
      eyebrow: 'Fitur',
      title: 'Semua yang dibutuhkan studio Anda, dalam satu workspace yang tenang.',
      subtitle:
        'Tide menggantikan papan tugas yang terpencar, email klien yang panjang, dan spreadsheet rumit dengan enam tampilan proyek cepat, milestone, approval klien bawaan, dan dukungan agen AI lewat MCP.',
      startTrial: `Coba gratis ${TRIAL_DAYS} hari`,
      seePricing: `Lihat harga flat (mulai Rp ${PRO.priceMonthlyIdr.toLocaleString('id-ID')}/bln)`,
      viewsEyebrow: 'Tampilan proyek',
      viewsTitle: 'Enam tampilan untuk pekerjaan yang sama, plus gambaran besarnya',
      viewsSubtitle:
        'Berpindah antara Board, List, Table, Kalender, Timeline, dan Milestone dalam satu klik tanpa kehilangan filter aktif, lalu lihat semua proyek sekaligus.',
      views: [
        {
          title: 'Tampilan Board',
          body: 'Geser kartu antar kolom kustom lengkap dengan prioritas, label, checklist, penanggung jawab, dan status approval.',
        },
        {
          title: 'Tampilan List',
          body: 'Pindai daftar tugas dengan cepat, urutkan berdasarkan nama, prioritas, atau tenggat, dan ubah status secara massal.',
        },
        {
          title: 'Tampilan Table',
          body: 'Tampilan padat bergaya spreadsheet untuk meninjau jadwal, pemilik tugas, tanggal mulai, dan tenggat secara berdampingan.',
        },
        {
          title: 'Tampilan Kalender',
          body: 'Pantau jadwal deliverable sebulan penuh dan seret tugas ke tanggal baru untuk menjadwalkan ulang secara instan.',
        },
        {
          title: 'Tampilan Timeline',
          body: 'Rencanakan proyek multi-minggu dengan bar tanggal mulai hingga tenggat agar jadwal rilis tetap terukur.',
        },
        {
          title: 'Milestone',
          body: 'Kelompokkan tugas ke fase seperti “Persetujuan desain” atau “Peluncuran”, masing-masing dengan tanggal dan bar progres yang terisi saat tugas mencapai Done.',
        },
        {
          title: 'Timeline workspace',
          body: 'Semua proyek aktif dalam satu roadmap, lengkap dengan tenggat dan milestone, agar jadwal yang bentrok terlihat sebelum Anda menjanjikan tanggal ke klien.',
        },
        {
          title: 'Filter dan tampilan tersimpan',
          body: 'Saring berdasarkan PIC, prioritas, tenggat, label, milestone, atau status approval, lalu simpan sebagai tampilan favorit Anda.',
        },
        {
          title: 'Ringkasan studio',
          body: 'Beranda workspace menampilkan tugas yang terlambat atau jatuh tempo minggu ini di semua proyek, proyek yang berisiko, dan hal yang menunggu klien.',
        },
      ],
      clientEyebrow: 'Kolaborasi klien',
      clientTitle: 'Libatkan klien tanpa membuka dapur internal tim Anda',
      clientSubtitle:
        'Sebagian besar aplikasi proyek memaksa Anda memilih: membiarkan klien di luar sistem atau membayar kursi penuh untuk mereka. Tide memberi setiap klien akses bersih ke proyek mereka secara gratis.',
      clientFeatures: [
        {
          title: 'Tamu klien gratis',
          body: 'Undang klien hanya ke proyek yang relevan bagi mereka. Tamu klien tidak pernah dihitung ke batas anggota tim.',
        },
        {
          title: 'Internal secara bawaan',
          body: 'Komentar, lampiran file, dan tugas internal tetap privat bagi tim sampai Anda memilih untuk membagikannya.',
        },
        {
          title: 'Approval sekali klik',
          body: 'Kirim tugas untuk disetujui klien beserta catatan. Klien menyetujui atau meminta revisi dalam satu klik dengan riwayat lengkap.',
        },
        {
          title: 'Tautan read-only',
          body: 'Bagikan tautan board langsung bagi stakeholder yang tidak perlu login. Nonaktifkan atau ganti tautan kapan saja.',
        },
        {
          title: 'Email atas nama studio Anda',
          body: 'Undangan, permintaan approval, dan notifikasi dikirim atas nama studio Anda melalui Tide dengan bahasa yang ramah klien.',
        },
        {
          title: 'Isolasi workspace ketat',
          body: 'Klien tidak akan pernah melihat klien lain, workspace internal, pengaturan tim, atau log aktivitas privat.',
        },
      ],
      teamEyebrow: 'Eksekusi harian',
      teamTitle: 'Detail cepat yang terasa setiap hari',
      teamSubtitle:
        'Dari kode tugas yang mudah disebut dan pencarian keyboard instan hingga panggilan proyek bawaan, Tide tetap ringan dan rapi di puluhan proyek aktif.',
      teamFeatures: [
        {
          title: 'ID tugas per proyek',
          body: 'Setiap tugas mendapat kode seperti NP-12 atau WEB-4 yang bisa disalin sekali klik dan dicari lewat ⌘K.',
        },
        {
          title: 'Tampilan Workload mingguan',
          body: 'Lihat beban kerja tiap anggota tim per minggu lintas proyek sebelum memberikan tugas tambahan.',
        },
        {
          title: 'Panggilan proyek bawaan',
          body: 'Mulai panggilan audio atau video langsung dari header proyek tanpa perlu berpindah aplikasi rapat.',
        },
        {
          title: 'Template proyek',
          body: 'Mulai proyek klien baru dari template bawaan atau buatan sendiri lengkap dengan kolom, checklist, dan jarak tenggat.',
        },
        {
          title: 'File menempel di tugas',
          body: 'Unggah brief, mockup, dan aset hingga 100 MB per file dengan penyimpanan privat dan kontrol visibilitas klien.',
        },
        {
          title: 'Pencarian instan ⌘K',
          body: 'Lompat langsung ke kode tugas, judul, proyek, atau komentar mana pun dari mana saja di workspace Anda.',
        },
      ],
      mcpBadge: 'Server MCP OAuth 2.1 bawaan',
      mcpTitle: 'Biarkan Claude, Gemini, Cursor, atau Antigravity mengelola tugas langsung',
      mcpBody:
        'Hubungkan agen coding AI yang mendukung MCP ke Tide menggunakan login OAuth 2.1 standar. Tanpa API key statis, dan hak akses workspace Anda otomatis berlaku.',
      mcpCta: 'Pelajari Tide MCP',
    },
    mcpPage: {
      badge: 'Server MCP Remote OAuth 2.1',
      title: 'Agen AI Anda, terhubung langsung ke Tide.',
      subtitle:
        'Arahkan Claude, Gemini, Cursor, atau Antigravity ke endpoint MCP bawaan Tide. Ubah spesifikasi menjadi papan proyek terstruktur, centang subtugas saat ngoding, dan cek progres setiap milestone langsung dari editor Anda.',
      startTrial: 'Mulai coba gratis',
      seeFeatures: 'Lihat semua fitur',
      worksWith: 'Kompatibel dengan:',
      clients: [
        'Claude Desktop & Claude Code',
        'Gemini CLI',
        'Cursor',
        'Antigravity',
        'Semua klien MCP Streamable HTTP',
      ],
      setupEyebrow: 'Terhubung dalam 30 detik',
      setupTitle: 'Satu URL. Login OAuth standar. Selesai.',
      setupBody:
        'Karena Tide mendukung standar OAuth 2.1 Protected Resource discovery, klien MCP modern otomatis membuka browser Anda untuk login dan menyetujui akses. Tidak ada token rahasia manual yang perlu disalin ke file konfigurasi.',
      setupBullets: [
        'Tersedia di semua paket Tide, termasuk paket Free',
        'Mendukung kode tugas seperti NP-1 dan GC-4 secara langsung',
        'Setiap perubahan langsung muncul di board tim Anda',
      ],
      configHeader: 'Konfigurasi klien MCP',
      workflowsEyebrow: 'Alur kerja nyata',
      workflowsTitle: 'Contoh perintah ke agen AI Anda',
      examples: [
        {
          prompt: '“Masukkan roadmap peluncuran 7 minggu kita ke proyek NeatPost lengkap dengan prioritas, tanggal mulai, dan checklist.”',
          calls: 'list_projects → bulk_create_tasks → manage_checklist',
          outcome: 'Membuat tugas NP-1 sampai NP-12 di kolom Backlog, In Progress, dan Launch dalam hitungan detik.',
        },
        {
          prompt: '“Tugas prioritas tinggi apa saja yang lewat tenggat minggu ini di seluruh proyek Rakit Works?”',
          calls: 'list_projects → list_tasks',
          outcome: 'Menampilkan ringkasan rapi lengkap dengan kode tugas (NP-4, GC-2), PIC, dan tenggatnya.',
        },
        {
          prompt: '“Pindahkan NP-7 ke Done, centang item verifikasi webhook, dan tulis ringkasan PR di komentar.”',
          calls: 'get_task → manage_checklist → update_task → add_comment',
          outcome: 'Memperbarui board dan catatan tim tanpa pernah keluar dari editor kode Anda.',
        },
        {
          prompt: '“Buat milestone Discovery, Design, dan Build di GymCore lengkap dengan tanggal, lalu masukkan tugas yang sesuai ke masing-masing.”',
          calls: 'manage_milestones → list_tasks → bulk_update_tasks',
          outcome: 'Membuat tiga fase bertanggal dan mengisinya, sehingga progres tampil di proyek dan timeline workspace.',
        },
      ],
      toolsEyebrow: '24 tool bawaan',
      toolsTitle: 'Siklus proyek lengkap lewat Streamable HTTP',
      tools: [
        { name: 'list_workspaces', desc: 'Melihat daftar workspace yang diikuti pengguna.' },
        { name: 'list_projects', desc: 'Menjelajahi proyek aktif beserta kode proyek (NP, WEB) dan statusnya.' },
        { name: 'get_project', desc: 'Membaca kolom, anggota tim, label, dan tenggat proyek.' },
        { name: 'list_tasks', desc: 'Menyaring tugas menurut status, prioritas, PIC, label, atau kata kunci.' },
        { name: 'get_task', desc: 'Membaca deskripsi lengkap, checklist, dan komentar, lewat ID atau kode seperti NP-12.' },
        { name: 'my_tasks', desc: 'Melihat tugas yang ditugaskan ke Anda di semua proyek: terlambat, hari ini, minggu ini.' },
        { name: 'search', desc: 'Mencari tugas, proyek, dan komentar di seluruh workspace Anda.' },
        { name: 'create_task', desc: 'Membuat tugas baru dengan prioritas, tanggal, label, dan PIC.' },
        { name: 'bulk_create_tasks', desc: 'Mengimpor seluruh rencana proyek atau roadmap sekaligus dalam satu panggilan.' },
        { name: 'update_task', desc: 'Memindahkan kolom, mengubah prioritas, jadwal, label, atau deskripsi tugas.' },
        { name: 'add_comment', desc: 'Menambahkan pembaruan progres atau catatan implementasi di tugas.' },
        { name: 'manage_checklist', desc: 'Menambah, mencentang, atau merapikan item checklist saat fitur selesai.' },
        { name: 'complete_task', desc: 'Menandai tugas selesai atau membukanya lagi, lewat kode seperti NP-12.' },
        { name: 'delete_task', desc: 'Menghapus tugas yang sudah tidak diperlukan.' },
        { name: 'manage_labels', desc: 'Melihat, membuat, mengganti nama, atau menghapus label workspace.' },
        { name: 'manage_milestones', desc: 'Melihat milestone beserta progresnya, atau menambah, mengubah tanggal, dan menghapusnya.' },
        { name: 'list_activity', desc: 'Membaca perubahan terbaru di tugas, proyek, atau workspace.' },
        { name: 'create_project', desc: 'Membuat proyek baru, kosong atau dari template.' },
        { name: 'list_templates', desc: 'Melihat template proyek bawaan dan yang tersimpan.' },
        { name: 'update_project', desc: 'Mengganti nama proyek, klien, tenggat, atau status kesehatan, atau mengarsipkannya.' },
        { name: 'manage_columns', desc: 'Menambah, mengganti nama, mengurutkan, atau menghapus kolom board.' },
        { name: 'move_task', desc: 'Memindahkan tugas beserta riwayatnya ke proyek lain.' },
        { name: 'bulk_update_tasks', desc: 'Memindahkan, mengubah prioritas, PIC, atau label banyak tugas sekaligus.' },
        { name: 'list_members', desc: 'Melihat anggota workspace, perannya, dan apa yang bisa dilihat klien.' },
      ],
      securityEyebrow: 'Model keamanan',
      securityTitle: 'Dibangun untuk tim multi-tenant sungguhan',
      securityPoints: [
        {
          title: 'OAuth 2.1 dengan PKCE (tanpa API key statis)',
          body: 'Saat menghubungkan agen, Tide terbuka di browser Anda: lihat apa yang bisa dilakukannya, lalu pilih izinkan atau batalkan. Agen kemudian menerima token OAuth yang memiliki masa berlaku.',
        },
        {
          title: 'Mengikuti hak akses workspace Anda',
          body: 'Setiap tool MCP memverifikasi keanggotaan dan peran workspace secara langsung. Klien atau non-anggota tidak bisa menembus batas tenant.',
        },
        {
          title: 'Mematuhi tugas internal dan peran tamu',
          body: 'Akun tamu tetap read-only dan tidak pernah melihat tugas internal, komentar privat, atau proyek milik klien lain.',
        },
        {
          title: 'Tanpa infrastruktur tambahan',
          body: 'Berjalan langsung di Tide pada /api/mcp melalui Streamable HTTP dengan discovery OAuth RFC 9728 bawaan.',
        },
      ],
      bottomTitle: 'Berikan agen AI Anda pelacak proyek yang rapi.',
      bottomCta: 'Mulai coba gratis',
    },
    comparePage: {
      eyebrow: 'Perbandingan',
      title: 'Kenapa studio kecil beralih ke Tide.',
      subtitle:
        'Aplikasi proyek berbayar per orang membuat tagihan membengkak setiap kali Anda menambah desainer atau freelancer. Tide menawarkan harga flat bulanan per workspace dengan kolaborasi klien bawaan.',
      matrixTitle: 'Perbandingan fitur dan harga',
      matrixSubtitle: `Berdasarkan halaman harga dan bantuan publik tiap aplikasi per ${PRICES_CHECKED.id}. Harga aplikasi lain adalah paket berbayar termurah yang mencukupi, ditagih tahunan jika tersedia, dengan kurs perkiraan.`,
      capabilityHeader: 'Kemampuan',
      rows: [
        {
          label: 'Model harga',
          tide: `Flat (Rp ${(PRO.priceMonthlyIdr / 1000).toFixed(0)}rb atau Rp ${(STUDIO.priceMonthlyIdr / 1000).toFixed(0)}rb/bln)`,
          linear: `Per orang (~${idrShort(PER_SEAT_USD.linear)}+/org)`,
          asana: `Per orang (~${idrShort(PER_SEAT_USD.asana)}+/org)`,
          clickup: `Per orang (~${idrShort(PER_SEAT_USD.clickup)}+/org)`,
          basecamp: `Flat per ukuran (~${idrShort(BASECAMP_USD.lowest)} s/d ${idrShort(BASECAMP_USD.unlimited)}/bln)`,
        },
        {
          label: `Biaya tim ${TEAM} orang`,
          tide: `Rp ${(PRO.priceMonthlyIdr / 1000).toFixed(0)}rb s/d Rp ${(STUDIO.priceMonthlyIdr / 1000).toFixed(0)}rb/bln`,
          linear: `~${idrShort(PER_SEAT_USD.linear * TEAM)}/bln`,
          asana: `~${idrShort(PER_SEAT_USD.asana * TEAM)}/bln`,
          clickup: `~${idrShort(PER_SEAT_USD.clickup * TEAM)}/bln`,
          basecamp: `~${idrShort(BASECAMP_USD.tenPeople)}/bln`,
        },
        { label: 'Tamu klien gratis', tide: true, linear: 'Ditagih sebagai anggota', asana: true, clickup: 'Kursi terbatas', basecamp: 'Dihitung pengguna' },
        { label: 'Komentar internal vs. klien', tide: true, linear: false, asana: false, clickup: false, basecamp: 'Per item' },
        { label: 'Approval klien sekali klik', tide: true, linear: false, asana: 'Paket lebih tinggi', clickup: 'Lewat komentar', basecamp: false },
        { label: 'Tautan bagikan read-only', tide: true, linear: 'Hanya dokumen', asana: true, clickup: true, basecamp: 'Per item' },
        {
          label: 'Board, List, Table, Kalender, Timeline',
          tide: true,
          linear: 'Board, List, Timeline',
          asana: true,
          clickup: true,
          basecamp: 'Kartu, daftar, kalender',
        },
        { label: 'Milestone dengan progres', tide: true, linear: true, asana: true, clickup: true, basecamp: 'Tanggal kalender' },
        { label: 'Semua proyek dalam satu timeline', tide: true, linear: true, asana: 'Paket lebih tinggi', clickup: true, basecamp: 'Lineup' },
        { label: 'ID tugas (mis. NP-12)', tide: true, linear: true, asana: true, clickup: 'Paket lebih tinggi', basecamp: false },
        { label: 'Server MCP resmi', tide: true, linear: true, asana: true, clickup: true, basecamp: true },
        { label: 'Panggilan video bawaan', tide: true, linear: false, asana: false, clickup: true, basecamp: false },
      ],
      yesLabel: 'Ya',
      noLabel: 'Tidak',
      fitTitle: 'Panduan memilih secara jujur',
      tradeoffs: [
        {
          title: 'Pilih Linear jika…',
          body: 'Anda adalah organisasi engineering murni yang fokus penuh pada otomasi PR GitHub, cycles, dan SLA tanpa kolaborasi klien eksternal.',
        },
        {
          title: 'Pilih Asana atau ClickUp jika…',
          body: 'Anda adalah perusahaan besar yang membutuhkan portofolio lintas departemen kompleks dan kustomisasi CRM tingkat enterprise.',
        },
        {
          title: 'Pilih Tide jika…',
          body: 'Anda adalah studio, agensi, atau tim produk gesit yang menginginkan tampilan cepat, portal klien bawaan, dan dukungan AI MCP dengan satu harga flat yang jelas.',
        },
      ],
      bottomTitle: `Coba Tide gratis selama ${TRIAL_DAYS} hari, tanpa kartu kredit.`,
      startTrial: 'Mulai coba gratis',
      viewPricing: 'Lihat harga',
    },
    changelogPage: {
      eyebrow: 'Pembaruan',
      title: 'Yang baru di Tide',
      subtitle: 'Pembaruan produk, penyempurnaan alur kerja, dan integrasi baru yang dirilis oleh Rakit Works.',
      releases: [
        {
          date: 'Desember 2026',
          tag: 'AI & Integrasi',
          title: 'Tool MCP untuk milestone',
          summary:
            'Agen AI kini bisa melihat, membuat, mengubah tanggal, dan menghapus milestone, memasukkan tugas ke dalamnya satu per satu atau sekaligus, serta menyaring tugas per milestone.',
          highlights: [
            'Tool baru manage_milestones, total kini 24 tool di Tide MCP',
            'get_project menampilkan progres setiap milestone',
            'Perubahan milestone oleh agen tercatat di riwayat tugas',
          ],
        },
        {
          date: 'Desember 2026',
          tag: 'Perencanaan',
          title: 'Milestone',
          summary:
            'Rencanakan proyek per fase. Setiap milestone punya nama, tanggal opsional, dan bar progres yang terisi saat tugasnya mencapai Done. Tersedia di Pro dan Studio.',
          highlights: [
            'Tampilan Milestone di samping Board, List, Table, Kalender, dan Timeline',
            'Pilih milestone dari detail tugas, dan saring tampilan mana pun per milestone',
            'Penanda milestone di timeline proyek dan timeline workspace',
          ],
        },
        {
          date: 'Desember 2026',
          tag: 'Perencanaan',
          title: 'Timeline workspace',
          summary:
            'Lihat semua proyek aktif dalam satu roadmap, lengkap dengan tugas, tenggat, dan milestone, agar peluncuran yang bertabrakan terlihat sebelum Anda berkomitmen pada tanggal. Tersedia di Pro dan Studio.',
          highlights: [
            'Satu baris per proyek, dari tugas pertama hingga tenggat',
            'Fokus ke satu proyek, atau saring per PIC, label, atau prioritas, dan buka tugas langsung dari grafik',
          ],
        },
        {
          date: 'Desember 2026',
          tag: 'AI & Integrasi',
          title: 'Tool MCP baru: cari tugas cepat, siapkan proyek, ubah tugas sekaligus',
          summary:
            'Agen bisa mencari tugas Anda, mencari di seluruh workspace, membuka tugas dari kodenya, membuat proyek dari template, mengatur kolom dan label, serta mengubah banyak tugas sekaligus.',
          highlights: [
            'my_tasks, search, dan get_task dengan kode seperti NP-12',
            'create_project, manage_columns, move_task, dan bulk_update_tasks',
            'list_activity dan list_members untuk melihat perubahan dan siapa saja di proyek',
          ],
        },
        {
          date: 'Desember 2026',
          tag: 'Produktivitas',
          title: 'Tide membuka workspace terakhir yang Anda pakai',
          summary:
            'Saat masuk, Anda langsung kembali ke workspace terakhir yang Anda kerjakan, bukan selalu workspace pertama di daftar.',
          highlights: ['Menghapus workspace kini membawa Anda ke workspace lain yang masih ada, bukan ke layar pembuatan workspace'],
        },
        {
          date: 'Desember 2026',
          tag: 'Billing',
          title: 'Harga flat per workspace lewat Polar dengan dukungan Rupiah (IDR)',
          summary:
            'Mengganti skema per seat dengan paket bulanan flat per workspace: Free (Rp 0), Pro (Rp 99.000/bulan flat hingga 8 anggota), dan Studio (Rp 249.000/bulan flat untuk anggota tanpa batas dan portal klien) melalui Polar.',
          highlights: [
            'Tidak ada lagi tagihan tak terduga saat mengundang atau mengeluarkan anggota tim',
            'Upgrade Pro ke Studio instan dengan dialog konfirmasi jelas dan prorata langsung',
            'Portal billing mandiri untuk kartu pembayaran, invoice, dan pembatalan',
          ],
        },
        {
          date: 'Desember 2026',
          tag: 'UI',
          title: 'Header proyek 2 tingkat yang lebih lega dan popover Filter ringkas',
          summary:
            'Merancang ulang header halaman proyek menjadi dua tingkat yang lapang dengan tab tampilan datar, lencana kode proyek, dan popover Filter ala Linear lengkap dengan chip filter aktif.',
          highlights: [
            'Ruang bernapas lebih baik antara identitas proyek dan toolbar tampilan',
            'Filter aktif tetap terlihat sebagai chip yang bisa dihapus sekali klik meski popover ditutup',
            'Pemotongan nama proyek panjang di sidebar lebih rapi dengan tooltip',
          ],
        },
        {
          date: 'Desember 2026',
          tag: 'Produktivitas',
          title: 'Kode tugas per proyek yang mudah disebut (NP-1, WEB-4)',
          summary:
            'Setiap proyek kini memiliki kode huruf kapital otomatis dan setiap tugas mendapat nomor berurutan sehingga tim maupun agen AI bisa merujuk tugas spesifik tanpa bingung.',
          highlights: [
            'Salin ID tugas sekali klik di Board, List, Table, Timeline, dan panel detail tugas',
            'Pencarian instan berdasarkan ID tugas di pencarian global ⌘K dan filter proyek',
            'Otomatis disertakan dalam respons tool MCP',
          ],
        },
        {
          date: 'Desember 2026',
          tag: 'AI & Integrasi',
          title: 'Server MCP Remote OAuth 2.1 bawaan',
          summary:
            'Hubungkan Claude, Gemini, Cursor, atau Antigravity langsung ke Tide melalui Streamable HTTP (/api/mcp) dengan login OAuth 2.1 standar dan 23 tool manajemen proyek.',
          highlights: [
            'Tanpa API key statis: login browser OAuth standar dengan PKCE dan layar izin',
            'Impor massal rencana proyek, ubah status, kirim komentar, dan centang checklist',
            'Mematuhi keanggotaan workspace, peran, dan batasan tamu pada setiap panggilan',
          ],
        },
        {
          date: 'Desember 2026',
          tag: 'Tampilan',
          title: 'Tampilan Timeline (Gantt)',
          summary:
            'Menambahkan tampilan proyek kelima di samping Board, List, Table, dan Kalender agar tim dapat memantau tanggal mulai, durasi, dan tenggat proyek multi-minggu.',
          highlights: [
            'Berbagi filter URL dan tampilan tersimpan yang sama dengan tampilan lainnya',
            'Menyorot pekerjaan terlambat dan jadwal aktif dalam sekali lihat',
          ],
        },
        {
          date: 'November 2026',
          tag: 'Klien',
          title: 'Portal klien, approval, tautan read-only, dan Workload',
          summary:
            'Merilis alur kerja studio Tide: undang tamu klien gratis ke proyek pilihan, simpan komentar dan file secara internal hingga dibagikan, minta persetujuan sekali klik, dan pantau beban tim per minggu.',
          highlights: [
            'Komentar, file, dan tugas bersifat internal secara bawaan',
            'Email klien dikirim atas nama studio Anda',
            'Tautan bagikan read-only untuk stakeholder tanpa perlu akun',
          ],
        },
      ],
      bottomTitle: 'Siap mencoba versi terbaru Tide?',
      bottomSubtitle: `Mulai coba gratis ${TRIAL_DAYS} hari tanpa kartu kredit.`,
      bottomCta: 'Mulai coba gratis',
    },
  },
};
