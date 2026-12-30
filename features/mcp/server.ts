import 'server-only';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, lt, max, ne, notInArray, or, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { z } from 'zod';
import { db } from '@/db/drizzle';
import {
  activityLog,
  checklistItem,
  comment,
  label,
  member,
  milestone,
  project,
  projectGuest,
  projectTemplate,
  task,
  taskAssignee,
  taskLabel,
  taskStatus,
  user as userTable,
  workspace,
} from '@/db/schema';
import { MAX_CHECKLIST_ITEMS } from '@/features/checklists/schema';
import { MAX_LABELS_PER_TASK, MAX_LABELS_PER_WORKSPACE } from '@/features/labels/schema';
import { ColumnRuleError, addColumn, deleteColumn, reorderColumns, setDefaultColumn } from '@/features/projects/columns';
import { createProjectInWorkspace } from '@/features/projects/create';
import { PROJECT_STATUSES } from '@/features/projects/details';
import { MAX_STATUSES_PER_PROJECT } from '@/features/projects/schema';
import { STATUS_COLOR_KEYS } from '@/features/projects/status-colors';
import { moveTaskToProject } from '@/features/tasks/move';
import { BUILTIN_TEMPLATES } from '@/features/templates/builtin';
import { PRIORITIES, PRIORITY_RANK } from '@/features/tasks/priority';
import { dueGroupInZone, isValidTimeZone } from '@/features/tasks/due-groups';
import { searchWorkspaceForUser } from '@/features/search/query';
import { MAX_DESCRIPTION_LENGTH } from '@/features/tasks/schema';
import { insertMilestone, MILESTONE_LIMIT_MESSAGE } from '@/features/milestones/create';
import { planGateProblem } from '@/lib/subscription';
import { formatTaskId, parseTaskIdentifier } from '@/features/tasks/identifier';
import { insertActivity } from '@/lib/activity';
import { AuthzError, assertStatusInProject, assertWorkspaceMembers, type Role } from '@/lib/authz';
import { followQuietly } from '@/lib/followers';
import { RateLimitError, enforceRateLimit } from '@/lib/rate-limit';
import { batchAssert, isBatchAssertFailure } from '@/lib/batch-guard';
import { isForeignKeyViolation, isUniqueViolation } from '@/lib/db-errors';
import { allocateTaskNumbers } from '@/lib/task-number';
import type { McpActor } from './auth';
import {
  requireChecklistItemAccessForUser,
  requireProjectAccessForUser,
  requireTaskAccessForUser,
  requireWorkspaceMemberForUser,
} from './authz';

const MAX_BULK_CREATE = 50;
/** Assigned tasks read before filtering by due group (in JS, per time zone). */
const MY_TASKS_SCAN_LIMIT = 1000;
const MY_TASK_DUE_GROUPS = ['overdue', 'today', 'week', 'later', 'none'] as const;
const MAX_ACTIVITY_PAGE = 100;
const MAX_BULK_UPDATE = 100;
/** Task events a client guest doesn't see, as in the task's activity panel. */
const GUEST_HIDDEN_TASK_ACTIONS = ['task.comment_added', 'task.file_added', 'task.file_removed', 'task.visibility_changed'];
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function ok(data: unknown): CallToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
  };
}

function fail(message: string): CallToolResult {
  return {
    isError: true,
    content: [{ type: 'text', text: message }],
  };
}

async function runTool(fn: () => Promise<CallToolResult>): Promise<CallToolResult> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AuthzError) return fail('Not found or insufficient permissions.');
    if (error instanceof RateLimitError) return fail(error.message);
    if (error instanceof ColumnRuleError) return fail(error.message);
    if (error instanceof z.ZodError) return fail(error.issues[0]?.message ?? 'Invalid arguments.');
    // Something it pointed at (a milestone, label or column) was deleted meanwhile.
    if (isForeignKeyViolation(error)) return fail(
        'Something this refers to (a milestone, label or column) was just deleted. Part of the change may already be saved: ' +
          'check the current state (for example with get_task or list_tasks) before retrying.',
      );
    console.error('[mcp] tool error:', error);
    return fail('Internal error while executing tool.');
  }
}

/**
 * Parses either a calendar day ("YYYY-MM-DD") or full ISO-8601 datetime string.
 * Date-only strings are anchored at 12:00 UTC so the displayed day stays stable
 * across time zones, matching Tide's calendar/timeline behavior.
 */
export function parseDueDateInput(
  raw: string,
  explicitHasTime?: boolean,
): { dueDate: Date; dueHasTime: boolean; dayKey: string } | null {
  const trimmed = raw.trim();
  if (ISO_DATE_RE.test(trimmed)) {
    const parsed = new Date(`${trimmed}T12:00:00.000Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
      return null;
    }
    return { dueDate: parsed, dueHasTime: explicitHasTime ?? false, dayKey: trimmed };
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    dueDate: parsed,
    dueHasTime: explicitHasTime ?? true,
    dayKey: parsed.toISOString().slice(0, 10),
  };
}

export function isValidStartDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

async function resolveDefaultStatusId(projectId: string): Promise<string | null> {
  const rows = await db
    .select({ id: taskStatus.id, isDefault: taskStatus.isDefault })
    .from(taskStatus)
    .where(eq(taskStatus.projectId, projectId))
    .orderBy(asc(taskStatus.order));

  const preferred = rows.find((r) => r.isDefault) ?? rows[0];
  return preferred?.id ?? null;
}

async function nextOrderInColumn(projectId: string, statusId: string): Promise<number> {
  const [row] = await db
    .select({ maxOrder: max(task.order) })
    .from(task)
    .where(and(eq(task.projectId, projectId), eq(task.statusId, statusId)));
  return (row?.maxOrder ?? -1) + 1;
}

/**
 * Finds the task behind an identifier such as "NP-12" among the workspaces the
 * user belongs to. Project keys are unique per workspace only, so the same
 * identifier can exist in two workspaces; then the caller must name one.
 * Tasks the user can't open (a guest's unshared or internal tasks) never
 * count, so the answer never reveals them.
 */
async function resolveTaskIdentifier(
  userId: string,
  identifier: string,
  scope: { workspaceId?: string; workspaceSlug?: string },
): Promise<{ taskId: string } | { error: string }> {
  const parsed = parseTaskIdentifier(identifier);
  if (!parsed) return { error: `"${identifier}" is not a task identifier like "NP-12".` };

  const conditions = [eq(project.key, parsed.key), eq(task.number, parsed.number)];
  if (scope.workspaceId) conditions.push(eq(workspace.id, scope.workspaceId));
  else if (scope.workspaceSlug) conditions.push(eq(workspace.slug, scope.workspaceSlug));

  // Only tasks the user can open, filtered in SQL before the limit: team
  // members see every task in their workspaces; a guest sees the non-internal
  // tasks of projects shared with them (the rule in requireTaskAccessForUser).
  const visible = await db
    .select({ taskId: task.id, workspaceSlug: workspace.slug })
    .from(task)
    .innerJoin(project, eq(project.id, task.projectId))
    .innerJoin(workspace, eq(workspace.id, project.workspaceId))
    .innerJoin(member, and(eq(member.workspaceId, workspace.id), eq(member.userId, userId)))
    .leftJoin(projectGuest, and(eq(projectGuest.projectId, project.id), eq(projectGuest.userId, userId)))
    .where(
      and(
        ...conditions,
        or(ne(member.role, 'guest'), and(isNotNull(projectGuest.projectId), eq(task.internal, false))),
      ),
    )
    .limit(10);

  const label = `${parsed.key}-${parsed.number}`;
  if (visible.length === 0) return { error: `No task ${label} found.` };
  if (visible.length > 1) {
    const slugs = visible.map((c) => c.workspaceSlug).join(', ');
    return { error: `${label} exists in several workspaces (${slugs}). Pass workspaceSlug to pick one.` };
  }
  return { taskId: visible[0].taskId };
}

/** Inputs shared by every tool that targets one task. */
const taskRefInput = {
  taskId: z.uuid().optional().describe('Task UUID'),
  identifier: z.string().trim().max(20).optional().describe('Task identifier shown in Tide, e.g. "NP-12"'),
  workspaceId: z.uuid().optional().describe('Narrows identifier lookup to one workspace'),
  workspaceSlug: z.string().min(1).optional().describe('Narrows identifier lookup to one workspace'),
};

/** The task UUID behind a taskId or an identifier, or the message to fail with. */
async function resolveTaskRef(
  userId: string,
  ref: { taskId?: string; identifier?: string; workspaceId?: string; workspaceSlug?: string },
): Promise<{ taskId: string } | { error: string }> {
  if (!ref.taskId === !ref.identifier) return { error: 'Provide exactly one of taskId or identifier.' };
  if (ref.taskId) return { taskId: ref.taskId };
  return resolveTaskIdentifier(userId, ref.identifier!, ref);
}

/** Whether every label belongs to the workspace (a label from elsewhere counts as unknown). */
async function labelsInWorkspace(labelIds: string[], workspaceId: string): Promise<boolean> {
  if (labelIds.length === 0) return true;
  const found = await db
    .select({ id: label.id })
    .from(label)
    .where(and(eq(label.workspaceId, workspaceId), inArray(label.id, labelIds)));
  return found.length === labelIds.length;
}

/** First and last status columns of a project (default column first if one is marked). */
async function projectColumns(projectId: string) {
  const rows = await db
    .select({ id: taskStatus.id, name: taskStatus.name, isDefault: taskStatus.isDefault })
    .from(taskStatus)
    .where(eq(taskStatus.projectId, projectId))
    .orderBy(asc(taskStatus.order));
  if (rows.length === 0) return null;
  return { open: rows.find((r) => r.isDefault) ?? rows[0], done: rows[rows.length - 1] };
}

/**
 * Checks milestones being put on tasks: the plan must include milestones
 * (Pro), and each must belong to the project. Null when fine, else the
 * message. Taking a task out of its milestone (null) needs neither.
 */
async function milestoneAssignmentProblem(
  milestoneIds: (string | null | undefined)[],
  ctx: { workspace: { id: string }; project: { id: string } },
): Promise<string | null> {
  const ids = [...new Set(milestoneIds.filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return null;
  const gated = await planGateProblem(ctx.workspace.id, 'milestones');
  if (gated) return gated;
  const found = await db
    .select({ id: milestone.id })
    .from(milestone)
    .where(and(eq(milestone.projectId, ctx.project.id), inArray(milestone.id, ids)));
  return found.length === ids.length ? null : 'Unknown milestone for this project. See manage_milestones action="list".';
}

/**
 * A project's milestones, soonest first (undated last), each with how many
 * of its tasks are done (in the project's last column). A guest's counts
 * leave out internal tasks, as everywhere else they look.
 */
async function milestonesWithProgress(projectId: string, guest: boolean) {
  const lastColumn = sql`(select s.id from ${taskStatus} s where s.project_id = ${projectId} order by s."order" desc limit 1)`;
  return db
    .select({
      id: milestone.id,
      name: milestone.name,
      dueDate: milestone.dueDate,
      taskCount: count(task.id),
      doneCount: sql<number>`count(${task.id}) filter (where ${task.statusId} = ${lastColumn})`.mapWith(Number),
    })
    .from(milestone)
    .leftJoin(task, and(eq(task.milestoneId, milestone.id), guest ? eq(task.internal, false) : undefined))
    .where(eq(milestone.projectId, projectId))
    .groupBy(milestone.id)
    .orderBy(asc(milestone.dueDate), asc(milestone.name));
}

export function createTideMcpServer(actor: McpActor): McpServer {
  const server = new McpServer({
    name: 'tide',
    version: '1.0.0',
  });

  // 1. list_workspaces
  server.registerTool(
    'list_workspaces',
    {
      title: 'List Workspaces',
      description: 'List all Tide workspaces the authenticated user belongs to.',
      annotations: { readOnlyHint: true },
    },
    async () =>
      runTool(async () => {
        const rows = await db
          .select({
            id: workspace.id,
            name: workspace.name,
            slug: workspace.slug,
            description: workspace.description,
            role: member.role,
            createdAt: workspace.createdAt,
          })
          .from(workspace)
          .innerJoin(member, and(eq(member.workspaceId, workspace.id), eq(member.userId, actor.userId)))
          .orderBy(asc(workspace.name));

        return ok({ workspaces: rows });
      }),
  );

  // 2. list_projects
  server.registerTool(
    'list_projects',
    {
      title: 'List Projects',
      description: 'List projects inside a workspace (provide workspaceId or workspaceSlug).',
      inputSchema: {
        workspaceId: z.uuid().optional().describe('Workspace UUID'),
        workspaceSlug: z.string().min(1).optional().describe('Workspace URL slug'),
        includeArchived: z.boolean().optional().default(false).describe('Include archived projects'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ workspaceId, workspaceSlug, includeArchived }) =>
      runTool(async () => {
        if (!workspaceId && !workspaceSlug) {
          return fail('Provide either workspaceId or workspaceSlug.');
        }

        const ctx = await requireWorkspaceMemberForUser(
          actor.userId,
          { workspaceId, workspaceSlug },
          { allowGuests: true },
        );

        const baseConditions = [eq(project.workspaceId, ctx.workspace.id)];
        if (!includeArchived) baseConditions.push(isNull(project.archivedAt));

        const rows =
          ctx.role === 'guest'
            ? await db
                .select({
                  id: project.id,
                  key: project.key,
                  name: project.name,
                  description: project.description,
                  status: project.status,
                  clientName: project.clientName,
                  deadline: project.deadline,
                  archivedAt: project.archivedAt,
                  updatedAt: project.updatedAt,
                })
                .from(project)
                .innerJoin(
                  projectGuest,
                  and(eq(projectGuest.projectId, project.id), eq(projectGuest.userId, actor.userId)),
                )
                .where(and(...baseConditions))
                .orderBy(asc(project.name))
            : await db
                .select({
                  id: project.id,
                  key: project.key,
                  name: project.name,
                  description: project.description,
                  status: project.status,
                  clientName: project.clientName,
                  deadline: project.deadline,
                  archivedAt: project.archivedAt,
                  updatedAt: project.updatedAt,
                })
                .from(project)
                .where(and(...baseConditions))
                .orderBy(asc(project.name));

        return ok({ workspace: ctx.workspace, role: ctx.role, projects: rows });
      }),
  );

  // 3. get_project
  server.registerTool(
    'get_project',
    {
      title: 'Get Project Details',
      description:
        'Get a project with its status columns (needed for statusId), milestones with progress, workspace labels, and assignable team members.',
      inputSchema: {
        projectId: z.uuid().describe('Project UUID'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ projectId }) =>
      runTool(async () => {
        const ctx = await requireProjectAccessForUser(actor.userId, projectId, { allowGuests: true });

        const [statuses, labels, members, milestones] = await Promise.all([
          db
            .select({
              id: taskStatus.id,
              name: taskStatus.name,
              order: taskStatus.order,
              color: taskStatus.color,
              isDefault: taskStatus.isDefault,
            })
            .from(taskStatus)
            .where(eq(taskStatus.projectId, ctx.project.id))
            .orderBy(asc(taskStatus.order)),
          db
            .select({ id: label.id, name: label.name, color: label.color })
            .from(label)
            .where(eq(label.workspaceId, ctx.workspace.id))
            .orderBy(asc(label.name)),
          db
            .select({
              userId: userTable.id,
              name: userTable.name,
              email: userTable.email,
              role: member.role,
            })
            .from(member)
            .innerJoin(userTable, eq(userTable.id, member.userId))
            .where(and(eq(member.workspaceId, ctx.workspace.id), ne(member.role, 'guest')))
            .orderBy(asc(userTable.name)),
          milestonesWithProgress(ctx.project.id, ctx.role === 'guest'),
        ]);

        return ok({
          project: ctx.project,
          workspace: ctx.workspace,
          statuses,
          milestones,
          labels,
          members,
        });
      }),
  );

  // 4. list_tasks
  server.registerTool(
    'list_tasks',
    {
      title: 'List Tasks',
      description: 'List tasks in a project with optional status, priority, assignee, milestone, or text search filters.',
      inputSchema: {
        projectId: z.uuid().describe('Project UUID'),
        statusId: z.uuid().optional().describe('Filter by status column UUID'),
        priority: z.enum(PRIORITIES).optional().describe('Filter by priority'),
        assigneeId: z.string().min(1).max(64).optional().describe('Filter by assigned user ID'),
        milestoneId: z
          .union([z.uuid(), z.literal('none')])
          .optional()
          .describe('Filter by milestone UUID, or "none" for tasks in no milestone'),
        query: z.string().trim().max(200).optional().describe('Case-insensitive substring match on title/description'),
        limit: z.number().int().min(1).max(200).optional().default(100).describe('Max tasks to return (default 100)'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ projectId, statusId, priority, assigneeId, milestoneId, query, limit }) =>
      runTool(async () => {
        const ctx = await requireProjectAccessForUser(actor.userId, projectId, { allowGuests: true });

        const conditions = [eq(task.projectId, ctx.project.id)];
        if (ctx.role === 'guest') conditions.push(eq(task.internal, false));
        if (statusId) conditions.push(eq(task.statusId, statusId));
        if (priority) conditions.push(eq(task.priority, priority));
        if (milestoneId) conditions.push(milestoneId === 'none' ? isNull(task.milestoneId) : eq(task.milestoneId, milestoneId));
        // In SQL, so the limit counts only matching tasks.
        if (assigneeId) {
          conditions.push(
            sql`exists (select 1 from ${taskAssignee} where ${taskAssignee.taskId} = ${task.id} and ${taskAssignee.userId} = ${assigneeId})`,
          );
        }
        if (query) {
          const parsedId = parseTaskIdentifier(query);
          const pattern = `%${query}%`;
          const searchCondition =
            parsedId && parsedId.key === ctx.project.key
              ? or(eq(task.number, parsedId.number), ilike(task.title, pattern), ilike(task.description, pattern))
              : or(ilike(task.title, pattern), ilike(task.description, pattern));
          if (searchCondition) conditions.push(searchCondition);
        }

        const taskRows = await db
          .select({
            id: task.id,
            number: task.number,
            title: task.title,
            priority: task.priority,
            statusId: task.statusId,
            statusName: taskStatus.name,
            startDate: task.startDate,
            dueDate: task.dueDate,
            dueHasTime: task.dueHasTime,
            internal: task.internal,
            milestoneId: task.milestoneId,
            order: task.order,
            createdAt: task.createdAt,
            updatedAt: task.updatedAt,
          })
          .from(task)
          .innerJoin(taskStatus, eq(taskStatus.id, task.statusId))
          .where(and(...conditions))
          .orderBy(asc(taskStatus.order), asc(task.order))
          .limit(limit);

        if (taskRows.length === 0) {
          return ok({ projectId: ctx.project.id, count: 0, tasks: [] });
        }

        const taskIds = taskRows.map((t) => t.id);
        const [assignees, labels, checklists] = await Promise.all([
          db
            .select({ taskId: taskAssignee.taskId, userId: taskAssignee.userId })
            .from(taskAssignee)
            .where(inArray(taskAssignee.taskId, taskIds)),
          db
            .select({ taskId: taskLabel.taskId, labelId: taskLabel.labelId })
            .from(taskLabel)
            .where(inArray(taskLabel.taskId, taskIds)),
          db
            .select({ taskId: checklistItem.taskId, done: checklistItem.done })
            .from(checklistItem)
            .where(inArray(checklistItem.taskId, taskIds)),
        ]);

        const assigneesByTask = new Map<string, string[]>();
        for (const a of assignees) {
          const list = assigneesByTask.get(a.taskId) ?? [];
          list.push(a.userId);
          assigneesByTask.set(a.taskId, list);
        }

        const labelsByTask = new Map<string, string[]>();
        for (const l of labels) {
          const list = labelsByTask.get(l.taskId) ?? [];
          list.push(l.labelId);
          labelsByTask.set(l.taskId, list);
        }

        const checklistByTask = new Map<string, { done: number; total: number }>();
        for (const c of checklists) {
          const entry = checklistByTask.get(c.taskId) ?? { done: 0, total: 0 };
          entry.total += 1;
          if (c.done) entry.done += 1;
          checklistByTask.set(c.taskId, entry);
        }

        const enriched = taskRows.map((t) => ({
          ...t,
          identifier: formatTaskId(ctx.project.key, t.number),
          assigneeIds: assigneesByTask.get(t.id) ?? [],
          labelIds: labelsByTask.get(t.id) ?? [],
          checklistProgress: checklistByTask.get(t.id) ?? null,
        }));

        return ok({ projectId: ctx.project.id, count: enriched.length, tasks: enriched });
      }),
  );

  // 5. get_task
  server.registerTool(
    'get_task',
    {
      title: 'Get Task Details',
      description:
        'Get full details of a task including description, assignees, labels, checklist items, and comments. ' +
        'Pass taskId, or identifier (e.g. "NP-12") with an optional workspace when the same key exists in several workspaces.',
      inputSchema: taskRefInput,
      annotations: { readOnlyHint: true },
    },
    async (ref) =>
      runTool(async () => {
        const resolved = await resolveTaskRef(actor.userId, ref);
        if ('error' in resolved) return fail(resolved.error);
        const ctx = await requireTaskAccessForUser(actor.userId, resolved.taskId, { allowGuests: true });

        const [statusRow, milestoneRow, assignees, labels, checklist, comments] = await Promise.all([
          db
            .select({ id: taskStatus.id, name: taskStatus.name })
            .from(taskStatus)
            .where(eq(taskStatus.id, ctx.task.statusId))
            .limit(1),
          ctx.task.milestoneId
            ? db
                .select({ id: milestone.id, name: milestone.name, dueDate: milestone.dueDate })
                .from(milestone)
                .where(eq(milestone.id, ctx.task.milestoneId))
                .limit(1)
            : [],
          db
            .select({ userId: userTable.id, name: userTable.name, email: userTable.email })
            .from(taskAssignee)
            .innerJoin(userTable, eq(userTable.id, taskAssignee.userId))
            .where(eq(taskAssignee.taskId, ctx.task.id)),
          db
            .select({ id: label.id, name: label.name, color: label.color })
            .from(taskLabel)
            .innerJoin(label, eq(label.id, taskLabel.labelId))
            .where(eq(taskLabel.taskId, ctx.task.id)),
          db
            .select({
              id: checklistItem.id,
              title: checklistItem.title,
              done: checklistItem.done,
              position: checklistItem.position,
            })
            .from(checklistItem)
            .where(eq(checklistItem.taskId, ctx.task.id))
            .orderBy(asc(checklistItem.position)),
          db
            .select({
              id: comment.id,
              body: comment.body,
              clientVisible: comment.clientVisible,
              createdAt: comment.createdAt,
              authorId: userTable.id,
              authorName: userTable.name,
            })
            .from(comment)
            .innerJoin(userTable, eq(userTable.id, comment.authorId))
            .where(
              ctx.role === 'guest'
                ? and(eq(comment.taskId, ctx.task.id), eq(comment.clientVisible, true))
                : eq(comment.taskId, ctx.task.id),
            )
            .orderBy(desc(comment.createdAt))
            .limit(50),
        ]);

        return ok({
          task: {
            ...ctx.task,
            identifier: formatTaskId(ctx.project.key, ctx.task.number),
            projectId: ctx.project.id,
            statusName: statusRow[0]?.name ?? null,
          },
          milestone: milestoneRow[0] ?? null,
          assignees,
          labels,
          checklist,
          comments,
        });
      }),
  );

  // 6. create_task
  server.registerTool(
    'create_task',
    {
      title: 'Create Task',
      description:
        'Create a new task in a Tide project. If statusId is omitted, uses the project default column.',
      inputSchema: {
        projectId: z.uuid().describe('Project UUID'),
        title: z.string().trim().min(1).max(255).describe('Task title'),
        description: z.string().trim().max(MAX_DESCRIPTION_LENGTH).optional().describe('Markdown description'),
        statusId: z.uuid().optional().describe('Status column UUID (defaults to project default column)'),
        priority: z.enum(PRIORITIES).optional().default('medium').describe('Task priority'),
        startDate: z.string().optional().describe('Start date in YYYY-MM-DD format'),
        dueDate: z.string().optional().describe('Due date as YYYY-MM-DD or ISO-8601 datetime'),
        dueHasTime: z.boolean().optional().describe('Whether dueDate includes a specific time'),
        internal: z.boolean().optional().default(false).describe('Hide task from client guests'),
        assigneeIds: z.array(z.string().min(1).max(64)).max(50).optional().describe('User IDs to assign'),
        labelIds: z.array(z.uuid()).max(MAX_LABELS_PER_TASK).optional().describe('Workspace label UUIDs to add'),
        milestoneId: z.uuid().optional().describe('Milestone of this project to put the task in (Pro)'),
        checklistTitles: z
          .array(z.string().trim().min(1).max(255))
          .max(MAX_CHECKLIST_ITEMS)
          .optional()
          .describe('Optional checklist steps to add'),
      },
      annotations: { destructiveHint: false },
    },
    async (args) =>
      runTool(async () => {
        const ctx = await requireProjectAccessForUser(actor.userId, args.projectId);
        await enforceRateLimit('taskCreate', actor.userId);

        const resolvedStatusId = args.statusId ?? (await resolveDefaultStatusId(ctx.project.id));
        if (!resolvedStatusId) return fail('Project has no status columns.');
        if (args.statusId) await assertStatusInProject(resolvedStatusId, ctx.project.id);

        if (args.startDate && !isValidStartDate(args.startDate)) {
          return fail('startDate must be a valid YYYY-MM-DD calendar date.');
        }

        let parsedDue: ReturnType<typeof parseDueDateInput> = null;
        if (args.dueDate) {
          parsedDue = parseDueDateInput(args.dueDate, args.dueHasTime);
          if (!parsedDue) return fail('dueDate must be YYYY-MM-DD or a valid ISO-8601 timestamp.');
        }

        if (args.startDate && parsedDue && args.startDate > parsedDue.dayKey) {
          return fail('startDate cannot be after dueDate.');
        }

        const uniqueAssignees = [...new Set(args.assigneeIds ?? [])];
        if (uniqueAssignees.length > 0) {
          await assertWorkspaceMembers(uniqueAssignees, ctx.workspace.id);
        }
        const uniqueLabels = [...new Set(args.labelIds ?? [])];
        if (!(await labelsInWorkspace(uniqueLabels, ctx.workspace.id))) {
          return fail('Unknown label for this workspace.');
        }
        const milestoneProblem = await milestoneAssignmentProblem([args.milestoneId], ctx);
        if (milestoneProblem) return fail(milestoneProblem);

        const order = await nextOrderInColumn(ctx.project.id, resolvedStatusId);
        const number = await allocateTaskNumbers(ctx.project.id, 1);

        const [created] = await db
          .insert(task)
          .values({
            number,
            title: args.title,
            description: args.description || null,
            priority: args.priority,
            startDate: args.startDate ?? null,
            dueDate: parsedDue?.dueDate ?? null,
            dueHasTime: parsedDue?.dueHasTime ?? false,
            internal: args.internal,
            milestoneId: args.milestoneId ?? null,
            order,
            projectId: ctx.project.id,
            statusId: resolvedStatusId,
          })
          .returning();

        if (uniqueAssignees.length > 0) {
          await db.insert(taskAssignee).values(
            uniqueAssignees.map((uid) => ({ taskId: created.id, userId: uid })),
          );
        }

        if (uniqueLabels.length > 0) {
          await db.insert(taskLabel).values(uniqueLabels.map((labelId) => ({ taskId: created.id, labelId })));
        }

        if (args.checklistTitles && args.checklistTitles.length > 0) {
          await db.insert(checklistItem).values(
            args.checklistTitles.map((title, idx) => ({
              taskId: created.id,
              title,
              position: idx,
            })),
          );
        }

        await insertActivity({
          workspaceId: ctx.workspace.id,
          actorId: actor.userId,
          action: 'task.created',
          projectId: ctx.project.id,
          taskId: created.id,
          metadata: { taskTitle: created.title },
        });
        await followQuietly(created.id, [actor.userId, ...uniqueAssignees]);

        return ok({ task: { ...created, identifier: formatTaskId(ctx.project.key, created.number) } });
      }),
  );

  // 7. bulk_create_tasks
  server.registerTool(
    'bulk_create_tasks',
    {
      title: 'Bulk Create Tasks',
      description: `Create up to ${MAX_BULK_CREATE} tasks in a project in one call (ideal for importing sprints or roadmaps).`,
      inputSchema: {
        projectId: z.uuid().describe('Project UUID'),
        tasks: z
          .array(
            z.object({
              title: z.string().trim().min(1).max(255),
              description: z.string().trim().max(MAX_DESCRIPTION_LENGTH).optional(),
              statusId: z.uuid().optional(),
              priority: z.enum(PRIORITIES).optional().default('medium'),
              startDate: z.string().optional(),
              dueDate: z.string().optional(),
              dueHasTime: z.boolean().optional(),
              internal: z.boolean().optional().default(false),
              assigneeIds: z.array(z.string().min(1).max(64)).max(50).optional(),
              milestoneId: z.uuid().optional(),
              checklistTitles: z.array(z.string().trim().min(1).max(255)).max(MAX_CHECKLIST_ITEMS).optional(),
            }),
          )
          .min(1)
          .max(MAX_BULK_CREATE),
      },
      annotations: { destructiveHint: false },
    },
    async ({ projectId, tasks: items }) =>
      runTool(async () => {
        const ctx = await requireProjectAccessForUser(actor.userId, projectId);
        await enforceRateLimit('taskCreate', actor.userId);

        const defaultStatusId = await resolveDefaultStatusId(ctx.project.id);
        if (!defaultStatusId) return fail('Project has no status columns.');

        // Validate all referenced statusIds, assignees, and dates before writing anything.
        const distinctStatusIds = [...new Set(items.map((i) => i.statusId).filter((s): s is string => Boolean(s)))];
        for (const sid of distinctStatusIds) {
          await assertStatusInProject(sid, ctx.project.id);
        }

        const allAssigneeIds = [...new Set(items.flatMap((i) => i.assigneeIds ?? []))];
        if (allAssigneeIds.length > 0) {
          await assertWorkspaceMembers(allAssigneeIds, ctx.workspace.id);
        }
        const milestoneProblem = await milestoneAssignmentProblem(
          items.map((i) => i.milestoneId),
          ctx,
        );
        if (milestoneProblem) return fail(milestoneProblem);

        const prepared = [];
        const orderByStatus = new Map<string, number>();

        for (let idx = 0; idx < items.length; idx++) {
          const item = items[idx];
          const statusId = item.statusId ?? defaultStatusId;

          if (item.startDate && !isValidStartDate(item.startDate)) {
            return fail(`tasks[${idx}].startDate must be a valid YYYY-MM-DD date.`);
          }
          let parsedDue: ReturnType<typeof parseDueDateInput> = null;
          if (item.dueDate) {
            parsedDue = parseDueDateInput(item.dueDate, item.dueHasTime);
            if (!parsedDue) return fail(`tasks[${idx}].dueDate is invalid.`);
          }
          if (item.startDate && parsedDue && item.startDate > parsedDue.dayKey) {
            return fail(`tasks[${idx}].startDate cannot be after dueDate.`);
          }

          let nextOrder = orderByStatus.get(statusId);
          if (nextOrder === undefined) {
            nextOrder = await nextOrderInColumn(ctx.project.id, statusId);
          }
          orderByStatus.set(statusId, nextOrder + 1);

          prepared.push({
            id: crypto.randomUUID(),
            title: item.title,
            description: item.description || null,
            priority: item.priority,
            startDate: item.startDate ?? null,
            dueDate: parsedDue?.dueDate ?? null,
            dueHasTime: parsedDue?.dueHasTime ?? false,
            internal: item.internal,
            milestoneId: item.milestoneId ?? null,
            order: nextOrder,
            projectId: ctx.project.id,
            statusId,
            assigneeIds: [...new Set(item.assigneeIds ?? [])],
            checklistTitles: item.checklistTitles ?? [],
          });
        }

        const firstNumber = await allocateTaskNumbers(ctx.project.id, prepared.length);

        const created = await db
          .insert(task)
          .values(
            prepared.map((p, i) => ({
              id: p.id,
              number: firstNumber + i,
              title: p.title,
              description: p.description,
              priority: p.priority,
              startDate: p.startDate,
              dueDate: p.dueDate,
              dueHasTime: p.dueHasTime,
              internal: p.internal,
              milestoneId: p.milestoneId,
              order: p.order,
              projectId: p.projectId,
              statusId: p.statusId,
            })),
          )
          .returning({ id: task.id, number: task.number, title: task.title, statusId: task.statusId });

        const assigneeRows = prepared.flatMap((p) =>
          p.assigneeIds.map((uid) => ({ taskId: p.id, userId: uid })),
        );
        if (assigneeRows.length > 0) {
          await db.insert(taskAssignee).values(assigneeRows);
        }

        const checklistRows = prepared.flatMap((p) =>
          p.checklistTitles.map((title, position) => ({ taskId: p.id, title, position })),
        );
        if (checklistRows.length > 0) {
          await db.insert(checklistItem).values(checklistRows);
        }

        for (const row of created) {
          await insertActivity({
            workspaceId: ctx.workspace.id,
            actorId: actor.userId,
            action: 'task.created',
            projectId: ctx.project.id,
            taskId: row.id,
            metadata: { taskTitle: row.title },
          });
        }

        return ok({
          count: created.length,
          tasks: created.map((t) => ({ ...t, identifier: formatTaskId(ctx.project.key, t.number) })),
        });
      }),
  );

  // 8. update_task
  server.registerTool(
    'update_task',
    {
      title: 'Update Task',
      description:
        'Update a task’s title, description, status column, priority, startDate, dueDate, visibility, assignees, labels, or milestone. ' +
        'Pass taskId or identifier (e.g. "NP-12").',
      inputSchema: {
        ...taskRefInput,
        title: z.string().trim().min(1).max(255).optional(),
        description: z.string().trim().max(MAX_DESCRIPTION_LENGTH).nullable().optional(),
        statusId: z.uuid().optional(),
        priority: z.enum(PRIORITIES).optional(),
        startDate: z.string().nullable().optional().describe('YYYY-MM-DD or null to clear'),
        dueDate: z.string().nullable().optional().describe('YYYY-MM-DD, ISO-8601 timestamp, or null to clear'),
        dueHasTime: z.boolean().optional(),
        internal: z.boolean().optional(),
        assigneeIds: z.array(z.string().min(1).max(64)).max(50).optional().describe('Replaces current assignees'),
        labelIds: z
          .array(z.uuid())
          .max(MAX_LABELS_PER_TASK)
          .optional()
          .describe('Replaces current labels (workspace label UUIDs from get_project or manage_labels)'),
        milestoneId: z
          .uuid()
          .nullable()
          .optional()
          .describe('Milestone of the task’s project (Pro), or null to take it out of its milestone'),
      },
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    async (args) =>
      runTool(async () => {
        const resolved = await resolveTaskRef(actor.userId, args);
        if ('error' in resolved) return fail(resolved.error);
        const ctx = await requireTaskAccessForUser(actor.userId, resolved.taskId);

        if (args.statusId) {
          await assertStatusInProject(args.statusId, ctx.project.id);
        }

        if (args.startDate !== undefined && args.startDate !== null && !isValidStartDate(args.startDate)) {
          return fail('startDate must be a valid YYYY-MM-DD calendar date or null.');
        }

        let nextDueDate: Date | null | undefined = undefined;
        let nextDueHasTime: boolean | undefined = undefined;
        let nextDueDayKey: string | null = ctx.task.dueDate
          ? ctx.task.dueDate.toISOString().slice(0, 10)
          : null;

        if (args.dueDate === null) {
          nextDueDate = null;
          nextDueHasTime = false;
          nextDueDayKey = null;
        } else if (args.dueDate !== undefined) {
          const parsed = parseDueDateInput(args.dueDate, args.dueHasTime);
          if (!parsed) return fail('dueDate must be YYYY-MM-DD or a valid ISO-8601 timestamp.');
          nextDueDate = parsed.dueDate;
          nextDueHasTime = parsed.dueHasTime;
          nextDueDayKey = parsed.dayKey;
        }

        const effectiveStartDate = args.startDate === undefined ? ctx.task.startDate : args.startDate;
        if (effectiveStartDate && nextDueDayKey && effectiveStartDate > nextDueDayKey) {
          return fail('startDate cannot be after dueDate.');
        }

        const updates: Partial<typeof task.$inferInsert> = {};
        if (args.title !== undefined) updates.title = args.title;
        if (args.description !== undefined) updates.description = args.description || null;
        if (args.statusId !== undefined) updates.statusId = args.statusId;
        if (args.priority !== undefined) updates.priority = args.priority;
        if (args.startDate !== undefined) updates.startDate = args.startDate;
        if (nextDueDate !== undefined) {
          updates.dueDate = nextDueDate;
          updates.dueHasTime = nextDueHasTime;
        }
        if (args.internal !== undefined) updates.internal = args.internal;
        if (args.milestoneId !== undefined) updates.milestoneId = args.milestoneId;

        if (Object.keys(updates).length === 0 && args.assigneeIds === undefined && args.labelIds === undefined) {
          return fail('Provide at least one field to update.');
        }
        const milestoneProblem = await milestoneAssignmentProblem([args.milestoneId], ctx);
        if (milestoneProblem) return fail(milestoneProblem);

        // Checked before any write, so a bad label changes nothing.
        const uniqueLabels = [...new Set(args.labelIds ?? [])];
        if (!(await labelsInWorkspace(uniqueLabels, ctx.workspace.id))) {
          return fail('Unknown label for this workspace.');
        }
        if (args.labelIds !== undefined) {
          await db.delete(taskLabel).where(eq(taskLabel.taskId, ctx.task.id));
          if (uniqueLabels.length > 0) {
            await db.insert(taskLabel).values(uniqueLabels.map((labelId) => ({ taskId: ctx.task.id, labelId })));
          }
        }

        if (args.assigneeIds !== undefined) {
          await enforceRateLimit('assignees', actor.userId);
          const uniqueAssignees = [...new Set(args.assigneeIds)];
          await assertWorkspaceMembers(uniqueAssignees, ctx.workspace.id);
          await db.delete(taskAssignee).where(eq(taskAssignee.taskId, ctx.task.id));
          if (uniqueAssignees.length > 0) {
            await db.insert(taskAssignee).values(
              uniqueAssignees.map((uid) => ({ taskId: ctx.task.id, userId: uid })),
            );
            await followQuietly(ctx.task.id, uniqueAssignees);
          }
        }

        let updatedRow = null;
        if (Object.keys(updates).length > 0) {
          const [row] = await db
            .update(task)
            .set(updates)
            .where(and(eq(task.id, ctx.task.id), eq(task.projectId, ctx.project.id)))
            .returning();
          // Moved to another project since access was checked: nothing was saved.
          if (!row) return fail('That task was just moved to another project. Look it up again and retry.');
          updatedRow = row;
        } else {
          const [row] = await db
            .select()
            .from(task)
            .where(eq(task.id, ctx.task.id))
            .limit(1);
          updatedRow = row;
        }

        if (args.statusId !== undefined && args.statusId !== ctx.task.statusId) {
          await insertActivity({
            workspaceId: ctx.workspace.id,
            actorId: actor.userId,
            action: 'task.status_changed',
            projectId: ctx.project.id,
            taskId: ctx.task.id,
            metadata: { taskTitle: updatedRow?.title ?? ctx.task.title },
          });
        } else if (args.title !== undefined && args.title !== ctx.task.title) {
          await insertActivity({
            workspaceId: ctx.workspace.id,
            actorId: actor.userId,
            action: 'task.title_changed',
            projectId: ctx.project.id,
            taskId: ctx.task.id,
            metadata: { taskTitle: args.title },
          });
        } else if (args.priority !== undefined && args.priority !== ctx.task.priority) {
          await insertActivity({
            workspaceId: ctx.workspace.id,
            actorId: actor.userId,
            action: 'task.priority_changed',
            projectId: ctx.project.id,
            taskId: ctx.task.id,
            metadata: { taskTitle: updatedRow?.title ?? ctx.task.title },
          });
        } else if (args.dueDate !== undefined) {
          await insertActivity({
            workspaceId: ctx.workspace.id,
            actorId: actor.userId,
            action: 'task.due_date_changed',
            projectId: ctx.project.id,
            taskId: ctx.task.id,
            metadata: { taskTitle: updatedRow?.title ?? ctx.task.title },
          });
        } else if (args.startDate !== undefined) {
          await insertActivity({
            workspaceId: ctx.workspace.id,
            actorId: actor.userId,
            action: 'task.start_date_changed',
            projectId: ctx.project.id,
            taskId: ctx.task.id,
            metadata: { taskTitle: updatedRow?.title ?? ctx.task.title },
          });
        }

        if (args.milestoneId !== undefined && args.milestoneId !== ctx.task.milestoneId) {
          const [named] = args.milestoneId
            ? await db.select({ name: milestone.name }).from(milestone).where(eq(milestone.id, args.milestoneId)).limit(1)
            : [];
          await insertActivity({
            workspaceId: ctx.workspace.id,
            actorId: actor.userId,
            action: 'task.milestone_changed',
            projectId: ctx.project.id,
            taskId: ctx.task.id,
            metadata: { taskTitle: updatedRow?.title ?? ctx.task.title, milestoneName: named?.name ?? '' },
          });
        }

        return ok({
          task: updatedRow
            ? { ...updatedRow, identifier: formatTaskId(ctx.project.key, updatedRow.number) }
            : null,
        });
      }),
  );

  // 9. add_comment
  server.registerTool(
    'add_comment',
    {
      title: 'Add Task Comment',
      description:
        'Post a comment on a task, by taskId or identifier (team comments default to internal; guest comments are client-visible).',
      inputSchema: {
        ...taskRefInput,
        body: z.string().trim().min(1).max(2000).describe('Comment body (Markdown supported)'),
        clientVisible: z.boolean().optional().default(false).describe('Whether client guests can see this comment'),
      },
      annotations: { destructiveHint: false },
    },
    async ({ body, clientVisible, ...ref }) =>
      runTool(async () => {
        const resolved = await resolveTaskRef(actor.userId, ref);
        if ('error' in resolved) return fail(resolved.error);
        const ctx = await requireTaskAccessForUser(actor.userId, resolved.taskId, { allowGuests: true });
        await enforceRateLimit('comments', actor.userId);

        const visible = ctx.role === 'guest' ? true : clientVisible;

        const [created] = await db
          .insert(comment)
          .values({
            taskId: ctx.task.id,
            authorId: actor.userId,
            body,
            clientVisible: visible,
          })
          .returning();

        await insertActivity({
          workspaceId: ctx.workspace.id,
          actorId: actor.userId,
          action: 'task.comment_added',
          projectId: ctx.project.id,
          taskId: ctx.task.id,
          metadata: { taskTitle: ctx.task.title },
        });
        if (ctx.role !== 'guest') {
          await followQuietly(ctx.task.id, [actor.userId]);
        }

        return ok({ comment: created });
      }),
  );

  // 10. manage_checklist
  server.registerTool(
    'manage_checklist',
    {
      title: 'Manage Task Checklist',
      description: 'Add checklist steps to a task, toggle/rename an existing step, or remove a step.',
      inputSchema: {
        action: z.enum(['add', 'update', 'delete']).describe('Checklist operation'),
        taskId: z.uuid().optional().describe('Task UUID (required when action = "add")'),
        titles: z
          .array(z.string().trim().min(1).max(255))
          .min(1)
          .max(MAX_CHECKLIST_ITEMS)
          .optional()
          .describe('Step titles (required when action = "add")'),
        itemId: z.uuid().optional().describe('Checklist item UUID (required when action = "update" or "delete")'),
        title: z.string().trim().min(1).max(255).optional().describe('New title (for action = "update")'),
        done: z.boolean().optional().describe('Completion state (for action = "update")'),
      },
      annotations: { destructiveHint: false },
    },
    async ({ action, taskId, titles, itemId, title, done }) =>
      runTool(async () => {
        if (action === 'add') {
          if (!taskId || !titles || titles.length === 0) {
            return fail('action="add" requires taskId and a non-empty titles array.');
          }
          const ctx = await requireTaskAccessForUser(actor.userId, taskId);
          const existing = await db
            .select({ position: checklistItem.position })
            .from(checklistItem)
            .where(eq(checklistItem.taskId, ctx.task.id));

          if (existing.length + titles.length > MAX_CHECKLIST_ITEMS) {
            return fail(`A task checklist can have at most ${MAX_CHECKLIST_ITEMS} items.`);
          }

          const startPos = existing.reduce((m, r) => Math.max(m, r.position), -1) + 1;
          const inserted = await db
            .insert(checklistItem)
            .values(titles.map((t, i) => ({ taskId: ctx.task.id, title: t, position: startPos + i })))
            .returning();

          return ok({ items: inserted });
        }

        if (!itemId) {
          return fail(`action="${action}" requires itemId.`);
        }

        const itemCtx = await requireChecklistItemAccessForUser(actor.userId, itemId);

        if (action === 'update') {
          if (title === undefined && done === undefined) {
            return fail('Provide title and/or done to update.');
          }
          const updates: Partial<typeof checklistItem.$inferInsert> = {};
          if (title !== undefined) updates.title = title;
          if (done !== undefined) updates.done = done;

          const [updated] = await db
            .update(checklistItem)
            .set(updates)
            .where(eq(checklistItem.id, itemCtx.item.id))
            .returning();

          return ok({ item: updated });
        }

        await db.delete(checklistItem).where(eq(checklistItem.id, itemCtx.item.id));
        return ok({ deleted: true, itemId: itemCtx.item.id });
      }),
  );

  // 11. my_tasks
  server.registerTool(
    'my_tasks',
    {
      title: 'My Tasks',
      description:
        "Tasks assigned to the authenticated user across all projects (or one workspace), like Tide's My tasks page. " +
        'Each task has a dueGroup (overdue, today, week, later, none) by calendar day in timeZone. ' +
        'Open tasks only unless includeDone; archived projects are left out.',
      inputSchema: {
        workspaceId: z.uuid().optional().describe('Only this workspace'),
        workspaceSlug: z.string().min(1).optional().describe('Only this workspace'),
        dueGroups: z
          .array(z.enum(MY_TASK_DUE_GROUPS))
          .min(1)
          .optional()
          .describe('Only these groups, e.g. ["overdue", "today"]. Omit for all.'),
        includeDone: z.boolean().optional().default(false).describe('Also return finished tasks (last column)'),
        timeZone: z
          .string()
          .optional()
          .default('UTC')
          .describe('IANA time zone for "today", e.g. "Asia/Jakarta" (default UTC)'),
        limit: z.number().int().min(1).max(200).optional().default(100).describe('Max tasks to return (default 100)'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ workspaceId, workspaceSlug, dueGroups, includeDone, timeZone, limit }) =>
      runTool(async () => {
        if (!isValidTimeZone(timeZone)) return fail(`Unknown time zone "${timeZone}". Use an IANA name such as "Asia/Jakarta".`);

        const conditions = [eq(taskAssignee.userId, actor.userId), isNull(project.archivedAt), ne(member.role, 'guest')];
        if (workspaceId || workspaceSlug) {
          // Guests aren't assigned work, as on the My tasks page.
          const ctx = await requireWorkspaceMemberForUser(actor.userId, { workspaceId, workspaceSlug });
          conditions.push(eq(project.workspaceId, ctx.workspace.id));
        }
        // The last column means done, the rule the board and reminders use.
        const lastColumn = sql`(select s.id from ${taskStatus} s where s.project_id = ${task.projectId} order by s."order" desc limit 1)`;
        if (!includeDone) conditions.push(sql`${task.statusId} <> ${lastColumn}`);

        const rows = await db
          .select({
            id: task.id,
            number: task.number,
            title: task.title,
            priority: task.priority,
            statusName: taskStatus.name,
            startDate: task.startDate,
            dueDate: task.dueDate,
            dueHasTime: task.dueHasTime,
            internal: task.internal,
            done: sql<boolean>`${task.statusId} = ${lastColumn}`,
            projectId: project.id,
            projectKey: project.key,
            projectName: project.name,
            workspaceSlug: workspace.slug,
          })
          .from(taskAssignee)
          .innerJoin(task, eq(task.id, taskAssignee.taskId))
          .innerJoin(taskStatus, eq(taskStatus.id, task.statusId))
          .innerJoin(project, eq(project.id, task.projectId))
          .innerJoin(workspace, eq(workspace.id, project.workspaceId))
          .innerJoin(member, and(eq(member.workspaceId, workspace.id), eq(member.userId, actor.userId)))
          .where(and(...conditions))
          .limit(MY_TASKS_SCAN_LIMIT);

        const now = new Date();
        const groupOrder = new Map<string, number>([...MY_TASK_DUE_GROUPS, 'done'].map((g, i) => [g, i]));
        const tasks = rows
          .map(({ number, projectKey, projectId, projectName, workspaceSlug: slug, ...rest }) => ({
            ...rest,
            identifier: formatTaskId(projectKey, number),
            dueGroup: rest.done ? ('done' as const) : dueGroupInZone(rest.dueDate, rest.dueHasTime, timeZone, now),
            project: { id: projectId, name: projectName },
            workspaceSlug: slug,
          }))
          .filter((t) => !dueGroups || t.dueGroup === 'done' || dueGroups.includes(t.dueGroup))
          .sort(
            (a, b) =>
              groupOrder.get(a.dueGroup)! - groupOrder.get(b.dueGroup)! ||
              (a.dueDate ? new Date(a.dueDate).getTime() : Infinity) -
                (b.dueDate ? new Date(b.dueDate).getTime() : Infinity) ||
              PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority],
          );

        return ok({
          timeZone,
          count: Math.min(tasks.length, limit),
          // Also when the scan itself hit its cap, so the caller knows to narrow it.
          truncated: tasks.length > limit || rows.length === MY_TASKS_SCAN_LIMIT,
          tasks: tasks.slice(0, limit),
        });
      }),
  );

  // 12. search
  server.registerTool(
    'search',
    {
      title: 'Search',
      description:
        "Search tasks (title, description or identifier such as \"NP-12\"), projects and comments, like Tide's search box. " +
        'Searches one workspace, or every workspace the user belongs to when none is given.',
      inputSchema: {
        query: z.string().trim().min(2).max(200).describe('Text to find (at least 2 characters)'),
        workspaceId: z.uuid().optional().describe('Only this workspace'),
        workspaceSlug: z.string().min(1).optional().describe('Only this workspace'),
        limit: z.number().int().min(1).max(50).optional().default(20).describe('Max results of each kind (default 20)'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ query, workspaceId, workspaceSlug, limit }) =>
      runTool(async () => {
        let workspaces: { id: string; slug: string; role: Role }[];
        if (workspaceId || workspaceSlug) {
          const ctx = await requireWorkspaceMemberForUser(
            actor.userId,
            { workspaceId, workspaceSlug },
            { allowGuests: true },
          );
          workspaces = [{ id: ctx.workspace.id, slug: ctx.workspace.slug, role: ctx.role }];
        } else {
          workspaces = await db
            .select({ id: workspace.id, slug: workspace.slug, role: member.role })
            .from(workspace)
            .innerJoin(member, and(eq(member.workspaceId, workspace.id), eq(member.userId, actor.userId)))
            .orderBy(asc(workspace.name));
        }

        const tasks = [];
        const projects = [];
        const comments = [];
        for (const ws of workspaces) {
          const hits = await searchWorkspaceForUser(actor.userId, ws, query, {
            tasks: limit,
            projects: limit,
            comments: limit,
          });
          if (!hits) continue;
          const projectRef = (id: string) => ({ id, name: hits.projects.get(id)?.name ?? null });
          for (const t of hits.tasks) {
            tasks.push({
              id: t.id,
              identifier: formatTaskId(hits.projects.get(t.projectId)?.key, t.number),
              title: t.title,
              statusName: t.statusName,
              project: projectRef(t.projectId),
              workspaceSlug: ws.slug,
            });
          }
          for (const p of hits.projectMatches) {
            projects.push({ id: p.id, name: p.name, archived: p.archived !== null, workspaceSlug: ws.slug });
          }
          for (const c of hits.comments) {
            comments.push({
              id: c.id,
              excerpt: c.body.length > 200 ? `${c.body.slice(0, 200)}…` : c.body,
              taskId: c.taskId,
              taskTitle: c.taskTitle,
              project: projectRef(c.projectId),
              workspaceSlug: ws.slug,
            });
          }
        }

        return ok({
          query,
          tasks: tasks.slice(0, limit),
          projects: projects.slice(0, limit),
          comments: comments.slice(0, limit),
        });
      }),
  );

  // 13. complete_task
  server.registerTool(
    'complete_task',
    {
      title: 'Complete or Reopen Task',
      description:
        "Mark a task done by moving it to its project's last column, or reopen it (reopen: true) into the default column. " +
        'Pass taskId or identifier (e.g. "NP-12").',
      inputSchema: {
        ...taskRefInput,
        reopen: z.boolean().optional().default(false).describe('Move the task back to the default column instead'),
      },
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    async ({ reopen, ...ref }) =>
      runTool(async () => {
        const resolved = await resolveTaskRef(actor.userId, ref);
        if ('error' in resolved) return fail(resolved.error);
        const ctx = await requireTaskAccessForUser(actor.userId, resolved.taskId);

        const columns = await projectColumns(ctx.project.id);
        if (!columns) return fail('Project has no status columns.');
        const target = reopen ? columns.open : columns.done;
        const identifier = formatTaskId(ctx.project.key, ctx.task.number);

        if (!reopen && ctx.task.statusId === columns.done.id) {
          return ok({ identifier, changed: false, status: { id: target.id, name: target.name }, message: 'Task is already done.' });
        }
        if (reopen && ctx.task.statusId !== columns.done.id) {
          return ok({ identifier, changed: false, status: { id: ctx.task.statusId }, message: 'Task is already open.' });
        }

        const order = await nextOrderInColumn(ctx.project.id, target.id);
        await db
          .update(task)
          .set({ statusId: target.id, order })
          .where(and(eq(task.id, ctx.task.id), eq(task.projectId, ctx.project.id)));

        await insertActivity({
          workspaceId: ctx.workspace.id,
          actorId: actor.userId,
          action: 'task.status_changed',
          projectId: ctx.project.id,
          taskId: ctx.task.id,
          metadata: { taskTitle: ctx.task.title },
        });

        return ok({ identifier, changed: true, status: { id: target.id, name: target.name } });
      }),
  );

  // 14. delete_task
  server.registerTool(
    'delete_task',
    {
      title: 'Delete Task',
      description:
        'Permanently delete a task with its comments, checklist and files. This cannot be undone. ' +
        'Pass taskId or identifier (e.g. "NP-12").',
      inputSchema: taskRefInput,
      annotations: { destructiveHint: true },
    },
    async (ref) =>
      runTool(async () => {
        const resolved = await resolveTaskRef(actor.userId, ref);
        if ('error' in resolved) return fail(resolved.error);
        const ctx = await requireTaskAccessForUser(actor.userId, resolved.taskId);

        await db.delete(task).where(and(eq(task.id, ctx.task.id), eq(task.projectId, ctx.project.id)));
        await insertActivity({
          workspaceId: ctx.workspace.id,
          actorId: actor.userId,
          action: 'task.deleted',
          projectId: ctx.project.id,
          taskId: null,
          metadata: { taskTitle: ctx.task.title },
        });

        return ok({ deleted: true, identifier: formatTaskId(ctx.project.key, ctx.task.number), title: ctx.task.title });
      }),
  );

  // 15. manage_labels
  server.registerTool(
    'manage_labels',
    {
      title: 'Manage Labels',
      description:
        'List, create, rename/recolor, or delete workspace labels. Labels are shared by every project in a workspace; ' +
        'put them on tasks with update_task labelIds. Deleting needs owner or admin.',
      inputSchema: {
        action: z.enum(['list', 'create', 'update', 'delete']).describe('Label operation'),
        workspaceId: z.uuid().optional().describe('Workspace (for list and create)'),
        workspaceSlug: z.string().min(1).optional().describe('Workspace (for list and create)'),
        labelId: z.uuid().optional().describe('Label UUID (for update and delete)'),
        name: z.string().trim().min(1).max(40).optional().describe('Label name (create, update)'),
        color: z.enum(STATUS_COLOR_KEYS).nullable().optional().describe('Label color (create, update)'),
      },
      annotations: { destructiveHint: true },
    },
    async ({ action, workspaceId, workspaceSlug, labelId, name, color }) =>
      runTool(async () => {
        if (action === 'list' || action === 'create') {
          if (!workspaceId && !workspaceSlug) return fail('Provide either workspaceId or workspaceSlug.');
          const ctx = await requireWorkspaceMemberForUser(actor.userId, { workspaceId, workspaceSlug });

          if (action === 'list') {
            const labels = await db
              .select({ id: label.id, name: label.name, color: label.color })
              .from(label)
              .where(eq(label.workspaceId, ctx.workspace.id))
              .orderBy(asc(label.name));
            return ok({ workspace: ctx.workspace, labels });
          }

          if (!name) return fail('action="create" requires name.');
          const [{ n }] = await db.select({ n: count() }).from(label).where(eq(label.workspaceId, ctx.workspace.id));
          if (n >= MAX_LABELS_PER_WORKSPACE) {
            return fail(`A workspace can have up to ${MAX_LABELS_PER_WORKSPACE} labels. Delete one you no longer use.`);
          }
          try {
            const [created] = await db
              .insert(label)
              .values({ workspaceId: ctx.workspace.id, name, color: color ?? null })
              .returning({ id: label.id, name: label.name, color: label.color });
            return ok({ label: created });
          } catch (error) {
            if (isUniqueViolation(error)) return fail(`There's already a label called "${name}".`);
            throw error;
          }
        }

        if (!labelId) return fail(`action="${action}" requires labelId.`);
        const [row] = await db
          .select({ workspaceId: label.workspaceId })
          .from(label)
          .where(eq(label.id, labelId))
          .limit(1);
        if (!row) return fail('Not found or insufficient permissions.');

        if (action === 'delete') {
          await requireWorkspaceMemberForUser(actor.userId, { workspaceId: row.workspaceId }, { roles: ['owner', 'admin'] });
          await db.delete(label).where(eq(label.id, labelId));
          return ok({ deleted: true, labelId });
        }

        await requireWorkspaceMemberForUser(actor.userId, { workspaceId: row.workspaceId });
        if (name === undefined && color === undefined) return fail('Provide name and/or color to update.');
        try {
          const [updated] = await db
            .update(label)
            .set({ ...(name !== undefined && { name }), ...(color !== undefined && { color }) })
            .where(eq(label.id, labelId))
            .returning({ id: label.id, name: label.name, color: label.color });
          return ok({ label: updated });
        } catch (error) {
          if (name && isUniqueViolation(error)) return fail(`There's already a label called "${name}".`);
          throw error;
        }
      }),
  );

  // manage_milestones
  server.registerTool(
    'manage_milestones',
    {
      title: 'Manage Milestones',
      description:
        'List, create, rename/re-date, or delete a project\'s milestones: phases with an optional date, like "Design sign-off". ' +
        'Put tasks in one with create_task, update_task or bulk_update_tasks milestoneId. ' +
        'Creating and editing need Pro or Studio; deleting keeps its tasks, without a milestone. List shows progress.',
      inputSchema: {
        action: z.enum(['list', 'create', 'update', 'delete']).describe('Milestone operation'),
        projectId: z.uuid().optional().describe('Project (for list and create)'),
        milestoneId: z.uuid().optional().describe('Milestone UUID (for update and delete)'),
        name: z.string().trim().min(1).max(100).optional().describe('Milestone name (create, update)'),
        dueDate: z
          .string()
          .nullable()
          .optional()
          .describe('Its day as YYYY-MM-DD, or null for no date (create, update)'),
      },
      annotations: { destructiveHint: true },
    },
    async ({ action, projectId, milestoneId, name, dueDate }) =>
      runTool(async () => {
        if (typeof dueDate === 'string' && !isValidStartDate(dueDate)) {
          return fail('dueDate must be a valid YYYY-MM-DD calendar date or null.');
        }

        if (action === 'list' || action === 'create') {
          if (!projectId) return fail(`action="${action}" requires projectId.`);
          if (action === 'list') {
            const ctx = await requireProjectAccessForUser(actor.userId, projectId, { allowGuests: true });
            return ok({ projectId: ctx.project.id, milestones: await milestonesWithProgress(ctx.project.id, ctx.role === 'guest') });
          }

          const ctx = await requireProjectAccessForUser(actor.userId, projectId);
          if (!name) return fail('action="create" requires name.');
          const gated = await planGateProblem(ctx.workspace.id, 'milestones');
          if (gated) return fail(gated);
          const created = await insertMilestone(ctx.project.id, name, dueDate ?? null);
          if (!created) return fail(MILESTONE_LIMIT_MESSAGE);
          return ok({ milestone: created });
        }

        if (!milestoneId) return fail(`action="${action}" requires milestoneId.`);
        const [row] = await db
          .select({ projectId: milestone.projectId })
          .from(milestone)
          .where(eq(milestone.id, milestoneId))
          .limit(1);
        if (!row) return fail('Not found or insufficient permissions.');
        // Team members of the milestone's project only.
        const ctx = await requireProjectAccessForUser(actor.userId, row.projectId);
        const scoped = and(eq(milestone.id, milestoneId), eq(milestone.projectId, ctx.project.id));

        if (action === 'delete') {
          // Allowed on any plan, so a downgraded workspace can tidy up.
          await db.delete(milestone).where(scoped);
          return ok({ deleted: true, milestoneId });
        }

        if (name === undefined && dueDate === undefined) return fail('Provide name and/or dueDate to update.');
        const gated = await planGateProblem(ctx.workspace.id, 'milestones');
        if (gated) return fail(gated);
        const [updated] = await db
          .update(milestone)
          .set({ ...(name !== undefined && { name }), ...(dueDate !== undefined && { dueDate }) })
          .where(scoped)
          .returning({ id: milestone.id, name: milestone.name, dueDate: milestone.dueDate });
        if (!updated) return fail('That milestone no longer exists.');
        return ok({ milestone: updated });
      }),
  );

  // 16. list_activity
  server.registerTool(
    'list_activity',
    {
      title: 'List Activity',
      description:
        'Recent activity, newest first: for one task (taskId or identifier), one project (projectId), or a whole workspace. ' +
        'Page back with the returned nextCursor as before.',
      inputSchema: {
        ...taskRefInput,
        projectId: z.uuid().optional().describe('Only this project'),
        actorId: z.string().min(1).max(64).optional().describe('Only actions by this user'),
        before: z.iso.datetime().optional().describe('Cursor: only activity older than this time'),
        limit: z.number().int().min(1).max(MAX_ACTIVITY_PAGE).optional().default(30).describe('Max entries (default 30)'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ projectId, actorId, before, limit, ...ref }) =>
      runTool(async () => {
        const conditions = [];
        let scope: Record<string, unknown>;

        if (ref.taskId || ref.identifier) {
          const resolved = await resolveTaskRef(actor.userId, ref);
          if ('error' in resolved) return fail(resolved.error);
          const ctx = await requireTaskAccessForUser(actor.userId, resolved.taskId, { allowGuests: true });
          conditions.push(eq(activityLog.taskId, ctx.task.id));
          // A client could learn about internal comments or files from these.
          if (ctx.role === 'guest') conditions.push(notInArray(activityLog.action, GUEST_HIDDEN_TASK_ACTIONS));
          scope = { task: formatTaskId(ctx.project.key, ctx.task.number) };
        } else if (projectId) {
          // Project and workspace feeds are for the team, as in the app.
          const ctx = await requireProjectAccessForUser(actor.userId, projectId);
          conditions.push(eq(activityLog.workspaceId, ctx.workspace.id), eq(activityLog.projectId, ctx.project.id));
          scope = { project: { id: ctx.project.id, name: ctx.project.name } };
        } else if (ref.workspaceId || ref.workspaceSlug) {
          const ctx = await requireWorkspaceMemberForUser(actor.userId, {
            workspaceId: ref.workspaceId,
            workspaceSlug: ref.workspaceSlug,
          });
          conditions.push(eq(activityLog.workspaceId, ctx.workspace.id));
          scope = { workspace: ctx.workspace };
        } else {
          return fail('Provide a task (taskId or identifier), a projectId, or a workspace.');
        }

        if (actorId) conditions.push(eq(activityLog.actorId, actorId));
        if (before) conditions.push(lt(activityLog.createdAt, new Date(before)));

        const rows = await db
          .select({
            id: activityLog.id,
            action: activityLog.action,
            metadata: activityLog.metadata,
            createdAt: activityLog.createdAt,
            taskId: activityLog.taskId,
            projectId: activityLog.projectId,
            actorId: userTable.id,
            actorName: userTable.name,
          })
          .from(activityLog)
          .innerJoin(userTable, eq(userTable.id, activityLog.actorId))
          .where(and(...conditions))
          .orderBy(desc(activityLog.createdAt))
          .limit(limit + 1);

        const hasMore = rows.length > limit;
        const items = hasMore ? rows.slice(0, limit) : rows;
        return ok({
          ...scope,
          count: items.length,
          nextCursor: hasMore ? new Date(items[items.length - 1].createdAt).toISOString() : null,
          activity: items,
        });
      }),
  );

  // 17. create_project
  server.registerTool(
    'create_project',
    {
      title: 'Create Project',
      description:
        'Create a project in a workspace: empty with To Do, In Progress and Done columns, or from a template ' +
        '(templateId from list_templates) with its columns, tasks, labels and checklists. ' +
        'Its task key (e.g. "NP") comes from the name. Team members only.',
      inputSchema: {
        workspaceId: z.uuid().optional().describe('Workspace UUID'),
        workspaceSlug: z.string().min(1).optional().describe('Workspace URL slug'),
        name: z.string().trim().min(1).max(100).describe('Project name'),
        description: z.string().trim().max(500).optional().describe('Short description'),
        templateId: z.string().min(1).max(64).optional().describe('Template to start from, e.g. "builtin:website"'),
        startDate: z.iso.date().optional().describe('YYYY-MM-DD the template schedule counts from (default today)'),
        timeZone: z.string().max(64).optional().describe('IANA time zone for template due dates (default UTC)'),
      },
      annotations: { destructiveHint: false },
    },
    async ({ workspaceId, workspaceSlug, name, description, templateId, startDate, timeZone }) =>
      runTool(async () => {
        if (!workspaceId && !workspaceSlug) return fail('Provide either workspaceId or workspaceSlug.');
        if (timeZone && !isValidTimeZone(timeZone)) return fail(`Unknown time zone "${timeZone}".`);
        const ctx = await requireWorkspaceMemberForUser(actor.userId, { workspaceId, workspaceSlug });

        const created = await createProjectInWorkspace({
          workspaceId: ctx.workspace.id,
          actorId: actor.userId,
          name,
          description,
          templateId,
          startDate,
          timeZone,
        });
        if ('error' in created) return fail(created.error);

        const [statuses, [{ tasks }]] = await Promise.all([
          db
            .select({ id: taskStatus.id, name: taskStatus.name, order: taskStatus.order, isDefault: taskStatus.isDefault })
            .from(taskStatus)
            .where(eq(taskStatus.projectId, created.project.id))
            .orderBy(asc(taskStatus.order)),
          db.select({ tasks: count() }).from(task).where(eq(task.projectId, created.project.id)),
        ]);
        const { id, name: projectName, key, description: projectDescription } = created.project;
        return ok({
          project: { id, name: projectName, key, description: projectDescription },
          workspace: ctx.workspace,
          template: created.templateName ?? null,
          statuses,
          taskCount: tasks,
        });
      }),
  );

  // 18. list_members
  server.registerTool(
    'list_members',
    {
      title: 'List Members',
      description:
        "People in a workspace with their roles (owner, admin, member, guest), and for guests the projects shared with them. " +
        'Use the userId values for assigneeIds. Team members only.',
      inputSchema: {
        workspaceId: z.uuid().optional().describe('Workspace UUID'),
        workspaceSlug: z.string().min(1).optional().describe('Workspace URL slug'),
        includeGuests: z.boolean().optional().default(true).describe('Include client guests (default true)'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ workspaceId, workspaceSlug, includeGuests }) =>
      runTool(async () => {
        if (!workspaceId && !workspaceSlug) return fail('Provide either workspaceId or workspaceSlug.');
        const ctx = await requireWorkspaceMemberForUser(actor.userId, { workspaceId, workspaceSlug });

        const conditions = [eq(member.workspaceId, ctx.workspace.id)];
        if (!includeGuests) conditions.push(ne(member.role, 'guest'));
        const rows = await db
          .select({
            userId: userTable.id,
            name: userTable.name,
            email: userTable.email,
            role: member.role,
            joinedAt: member.createdAt,
          })
          .from(member)
          .innerJoin(userTable, eq(userTable.id, member.userId))
          .where(and(...conditions))
          .orderBy(asc(userTable.name));

        const guestIds = rows.filter((r) => r.role === 'guest').map((r) => r.userId);
        const shared = guestIds.length
          ? await db
              .select({ userId: projectGuest.userId, projectId: project.id, projectName: project.name })
              .from(projectGuest)
              .innerJoin(project, eq(project.id, projectGuest.projectId))
              .where(and(eq(project.workspaceId, ctx.workspace.id), inArray(projectGuest.userId, guestIds)))
          : [];
        const sharedByGuest = new Map<string, { id: string; name: string }[]>();
        for (const s of shared) {
          const list = sharedByGuest.get(s.userId) ?? [];
          list.push({ id: s.projectId, name: s.projectName });
          sharedByGuest.set(s.userId, list);
        }

        return ok({
          workspace: ctx.workspace,
          count: rows.length,
          members: rows.map((r) =>
            r.role === 'guest' ? { ...r, sharedProjects: sharedByGuest.get(r.userId) ?? [] } : r,
          ),
        });
      }),
  );

  // 19. update_project
  server.registerTool(
    'update_project',
    {
      title: 'Update Project',
      description:
        "Change a project's name, description, client name, deadline or health status (on_track, at_risk, off_track, done), " +
        'or archive it (archived: true) or restore it. Archiving keeps everything and is reversible. Team members only.',
      inputSchema: {
        projectId: z.uuid().describe('Project UUID'),
        name: z.string().trim().min(1).max(100).optional(),
        description: z.string().trim().max(500).nullable().optional().describe('null clears it'),
        clientName: z.string().trim().max(100).nullable().optional().describe('null clears it'),
        deadline: z.iso.date().nullable().optional().describe('YYYY-MM-DD, or null to clear'),
        status: z.enum(PROJECT_STATUSES).nullable().optional().describe('Project health, or null to clear'),
        archived: z.boolean().optional().describe('true archives the project, false restores it'),
      },
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    async ({ projectId, archived, ...fields }) =>
      runTool(async () => {
        const ctx = await requireProjectAccessForUser(actor.userId, projectId);

        const updates: Partial<typeof project.$inferInsert> = {};
        if (fields.name !== undefined) updates.name = fields.name;
        if (fields.description !== undefined) updates.description = fields.description || null;
        if (fields.clientName !== undefined) updates.clientName = fields.clientName || null;
        if (fields.deadline !== undefined) updates.deadline = fields.deadline;
        if (fields.status !== undefined) updates.status = fields.status;
        if (Object.keys(updates).length === 0 && archived === undefined) {
          return fail('Provide at least one field to update.');
        }

        if (Object.keys(updates).length > 0) {
          await db.update(project).set(updates).where(eq(project.id, ctx.project.id));
          if (fields.name !== undefined && fields.name !== ctx.project.name) {
            await insertActivity({
              workspaceId: ctx.workspace.id,
              actorId: actor.userId,
              action: 'project.updated',
              projectId: ctx.project.id,
              metadata: { from: ctx.project.name, to: fields.name },
            });
          }
        }

        if (archived !== undefined) {
          const [changed] = await db
            .update(project)
            .set({ archivedAt: archived ? new Date() : null })
            .where(and(eq(project.id, ctx.project.id), archived ? isNull(project.archivedAt) : isNotNull(project.archivedAt)))
            .returning({ id: project.id });
          if (changed) {
            await insertActivity({
              workspaceId: ctx.workspace.id,
              actorId: actor.userId,
              action: archived ? 'project.archived' : 'project.restored',
              projectId: ctx.project.id,
              metadata: { projectName: fields.name ?? ctx.project.name },
            });
          }
        }

        const [row] = await db
          .select({
            id: project.id,
            key: project.key,
            name: project.name,
            description: project.description,
            clientName: project.clientName,
            deadline: project.deadline,
            status: project.status,
            archivedAt: project.archivedAt,
          })
          .from(project)
          .where(eq(project.id, ctx.project.id))
          .limit(1);
        return ok({ project: row });
      }),
  );

  // 20. manage_columns
  server.registerTool(
    'manage_columns',
    {
      title: 'Manage Board Columns',
      description:
        "Shape a project's board: add, rename/recolor, reorder, or delete columns, or set the default column for new tasks. " +
        'Deleting a column with tasks needs moveTasksTo; tasks are never deleted. ' +
        'The last column counts as done. Team members only.',
      inputSchema: {
        action: z.enum(['add', 'update', 'reorder', 'set_default', 'delete']).describe('Column operation'),
        projectId: z.uuid().optional().describe('Project UUID (for add and reorder)'),
        statusId: z.uuid().optional().describe('Column UUID (for update, set_default and delete)'),
        name: z.string().trim().min(1).max(64).optional().describe('Column name (add, update)'),
        color: z.enum(STATUS_COLOR_KEYS).nullable().optional().describe('Column color (update)'),
        statusIds: z
          .array(z.uuid())
          .min(1)
          .max(MAX_STATUSES_PER_PROJECT)
          .optional()
          .describe("Every column of the project in the new order (reorder)"),
        moveTasksTo: z.uuid().optional().describe("Column that receives the deleted column's tasks (delete)"),
      },
      annotations: { destructiveHint: true },
    },
    async ({ action, projectId, statusId, name, color, statusIds, moveTasksTo }) =>
      runTool(async () => {
        let ctx;
        let status: { id: string; isDefault: boolean } | null = null;
        if (action === 'add' || action === 'reorder') {
          if (!projectId) return fail(`action="${action}" requires projectId.`);
          ctx = await requireProjectAccessForUser(actor.userId, projectId);
        } else {
          if (!statusId) return fail(`action="${action}" requires statusId.`);
          const [row] = await db
            .select({ id: taskStatus.id, isDefault: taskStatus.isDefault, projectId: taskStatus.projectId })
            .from(taskStatus)
            .where(eq(taskStatus.id, statusId))
            .limit(1);
          if (!row) return fail('Not found or insufficient permissions.');
          ctx = await requireProjectAccessForUser(actor.userId, row.projectId);
          status = { id: row.id, isDefault: row.isDefault === true };
        }

        let result: Record<string, unknown> = {};
        if (action === 'add') {
          if (!name) return fail('action="add" requires name.');
          result = { added: await addColumn(ctx.project.id, name) };
        } else if (action === 'reorder') {
          if (!statusIds) return fail('action="reorder" requires statusIds.');
          await reorderColumns(ctx.project.id, statusIds);
        } else if (action === 'update') {
          if (name === undefined && color === undefined) return fail('Provide name and/or color to update.');
          await db
            .update(taskStatus)
            .set({ ...(name !== undefined && { name }), ...(color !== undefined && { color }) })
            .where(eq(taskStatus.id, status!.id));
        } else if (action === 'set_default') {
          await setDefaultColumn(ctx.project.id, status!.id);
        } else {
          result = await deleteColumn(ctx.project.id, status!, moveTasksTo);
        }

        const columns = await db
          .select({ id: taskStatus.id, name: taskStatus.name, order: taskStatus.order, color: taskStatus.color, isDefault: taskStatus.isDefault })
          .from(taskStatus)
          .where(eq(taskStatus.projectId, ctx.project.id))
          .orderBy(asc(taskStatus.order));
        return ok({ ...result, projectId: ctx.project.id, columns });
      }),
  );

  // 21. list_templates
  server.registerTool(
    'list_templates',
    {
      title: 'List Project Templates',
      description: "Built-in project templates and the workspace's saved ones, for create_project templateId. Team members only.",
      inputSchema: {
        workspaceId: z.uuid().optional().describe('Workspace UUID'),
        workspaceSlug: z.string().min(1).optional().describe('Workspace URL slug'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ workspaceId, workspaceSlug }) =>
      runTool(async () => {
        if (!workspaceId && !workspaceSlug) return fail('Provide either workspaceId or workspaceSlug.');
        const ctx = await requireWorkspaceMemberForUser(actor.userId, { workspaceId, workspaceSlug });
        const saved = await db
          .select({
            id: projectTemplate.id,
            name: projectTemplate.name,
            description: projectTemplate.description,
            taskCount: projectTemplate.taskCount,
          })
          .from(projectTemplate)
          .where(eq(projectTemplate.workspaceId, ctx.workspace.id))
          .orderBy(asc(projectTemplate.name));
        return ok({
          builtin: BUILTIN_TEMPLATES.map(({ id, name, description, taskCount }) => ({ id, name, description, taskCount })),
          saved,
        });
      }),
  );

  // 22. move_task
  server.registerTool(
    'move_task',
    {
      title: 'Move Task to Another Project',
      description:
        'Move a task with its comments, checklist, files and history to another active project in the same workspace. ' +
        'It lands in the column with the same name, else the default column, and gets a new identifier. Team members only.',
      inputSchema: {
        ...taskRefInput,
        targetProjectId: z.uuid().describe('Project to move the task to'),
      },
      annotations: { destructiveHint: false },
    },
    async ({ targetProjectId, ...ref }) =>
      runTool(async () => {
        const resolved = await resolveTaskRef(actor.userId, ref);
        if ('error' in resolved) return fail(resolved.error);
        const ctx = await requireTaskAccessForUser(actor.userId, resolved.taskId);

        const moved = await moveTaskToProject(ctx, targetProjectId, actor.userId);
        if ('error' in moved) return fail(moved.error);
        return ok({
          taskId: ctx.task.id,
          from: formatTaskId(ctx.project.key, ctx.task.number),
          identifier: formatTaskId(moved.projectKey, moved.number),
          project: { id: moved.projectId, name: moved.projectName },
          column: moved.column,
        });
      }),
  );

  // 23. bulk_update_tasks
  server.registerTool(
    'bulk_update_tasks',
    {
      title: 'Bulk Update Tasks',
      description:
        `Change up to ${MAX_BULK_UPDATE} tasks of one project at once: move column, set priority, due date or milestone, ` +
        'add or remove assignees and labels. Pick tasks by taskIds, identifiers (e.g. ["NP-3", "NP-7"]), ' +
        'or every task in fromStatusId (e.g. move everything in Review to Done). Team members only.',
      inputSchema: {
        projectId: z.uuid().describe('Project UUID'),
        taskIds: z.array(z.uuid()).min(1).max(MAX_BULK_UPDATE).optional(),
        identifiers: z.array(z.string().trim().max(20)).min(1).max(MAX_BULK_UPDATE).optional(),
        fromStatusId: z.uuid().optional().describe('Every task currently in this column'),
        statusId: z.uuid().optional().describe('Move to this column'),
        priority: z.enum(PRIORITIES).optional(),
        dueDate: z.string().nullable().optional().describe('YYYY-MM-DD, ISO-8601 timestamp, or null to clear'),
        dueHasTime: z.boolean().optional(),
        addAssigneeIds: z.array(z.string().min(1).max(64)).max(50).optional(),
        removeAssigneeIds: z.array(z.string().min(1).max(64)).max(50).optional(),
        addLabelIds: z.array(z.uuid()).max(MAX_LABELS_PER_TASK).optional(),
        removeLabelIds: z.array(z.uuid()).max(MAX_LABELS_PER_TASK).optional(),
        milestoneId: z.uuid().nullable().optional().describe('Put every task in this milestone (Pro), or null to take them out'),
      },
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    async (args) =>
      runTool(async () => {
        const selectors = [args.taskIds, args.identifiers, args.fromStatusId].filter((v) => v !== undefined);
        if (selectors.length !== 1) return fail('Provide exactly one of taskIds, identifiers, or fromStatusId.');
        const changes = [
          args.statusId,
          args.priority,
          args.dueDate,
          args.addAssigneeIds?.length,
          args.removeAssigneeIds?.length,
          args.addLabelIds?.length,
          args.removeLabelIds?.length,
          args.milestoneId,
        ];
        if (changes.every((c) => c === undefined || c === 0)) return fail('Provide at least one change.');

        const ctx = await requireProjectAccessForUser(actor.userId, args.projectId);
        if (args.statusId) await assertStatusInProject(args.statusId, ctx.project.id);
        if (args.fromStatusId) await assertStatusInProject(args.fromStatusId, ctx.project.id);

        // Find the tasks, all inside this project.
        let where;
        let wanted: number | null = null;
        if (args.taskIds) {
          const unique = [...new Set(args.taskIds)];
          where = inArray(task.id, unique);
          wanted = unique.length;
        } else if (args.identifiers) {
          const numbers = new Set<number>();
          for (const raw of args.identifiers) {
            const parsed = parseTaskIdentifier(raw);
            if (!parsed || parsed.key !== ctx.project.key) {
              return fail(`"${raw}" isn't a task of this project (its key is ${ctx.project.key ?? 'unset'}).`);
            }
            numbers.add(parsed.number);
          }
          // "NP-1" and "NP-01" are the same task: count numbers, not strings.
          where = inArray(task.number, [...numbers]);
          wanted = numbers.size;
        } else {
          where = eq(task.statusId, args.fromStatusId!);
        }
        const targets = await db
          .select({
            id: task.id,
            number: task.number,
            title: task.title,
            statusId: task.statusId,
            startDate: task.startDate,
            milestoneId: task.milestoneId,
          })
          .from(task)
          .where(and(eq(task.projectId, ctx.project.id), where))
          .orderBy(asc(task.order))
          .limit(MAX_BULK_UPDATE + 1);

        if (wanted !== null && targets.length !== wanted) {
          return fail(`Found ${targets.length} of ${wanted} tasks in this project. Check the IDs.`);
        }
        if (targets.length > MAX_BULK_UPDATE) {
          return fail(`That column has more than ${MAX_BULK_UPDATE} tasks. Update them in smaller groups.`);
        }
        if (targets.length === 0) return ok({ count: 0, tasks: [] });
        const ids = targets.map((t) => t.id);

        // Validate everything before the first write. These reads give clear
        // messages; the batch below checks the rules again under row locks.
        let parsedDue: ReturnType<typeof parseDueDateInput> = null;
        if (typeof args.dueDate === 'string') {
          parsedDue = parseDueDateInput(args.dueDate, args.dueHasTime);
          if (!parsedDue) return fail('dueDate must be YYYY-MM-DD or a valid ISO-8601 timestamp.');
          const dueDay = parsedDue.dayKey;
          const early = targets.find((t) => t.startDate && t.startDate > dueDay);
          if (early) {
            return fail(`${formatTaskId(ctx.project.key, early.number)} starts on ${early.startDate}, after that due date.`);
          }
        }
        const milestoneProblem = await milestoneAssignmentProblem([args.milestoneId], ctx);
        if (milestoneProblem) return fail(milestoneProblem);
        const addAssignees = [...new Set(args.addAssigneeIds ?? [])];
        if (addAssignees.length > 0) await assertWorkspaceMembers(addAssignees, ctx.workspace.id);
        const addLabels = [...new Set(args.addLabelIds ?? [])];
        if (!(await labelsInWorkspace(addLabels, ctx.workspace.id))) return fail('Unknown label for this workspace.');
        const removeLabels = new Set(args.removeLabelIds ?? []);
        if (addLabels.length > 0) {
          const existing = await db
            .select({ taskId: taskLabel.taskId, labelId: taskLabel.labelId })
            .from(taskLabel)
            .where(inArray(taskLabel.taskId, ids));
          const byTask = new Map<string, Set<string>>();
          for (const r of existing) {
            if (removeLabels.has(r.labelId)) continue;
            const set = byTask.get(r.taskId) ?? new Set<string>();
            set.add(r.labelId);
            byTask.set(r.taskId, set);
          }
          const over = targets.find((t) => new Set([...(byTask.get(t.id) ?? []), ...addLabels]).size > MAX_LABELS_PER_TASK);
          if (over) {
            return fail(`${formatTaskId(ctx.project.key, over.number)} would have more than ${MAX_LABELS_PER_TASK} labels.`);
          }
        }

        const updates: Partial<typeof task.$inferInsert> = {};
        if (args.statusId) updates.statusId = args.statusId;
        if (args.priority) updates.priority = args.priority;
        if (args.milestoneId !== undefined) updates.milestoneId = args.milestoneId;
        if (args.dueDate === null) {
          updates.dueDate = null;
          updates.dueHasTime = false;
        } else if (parsedDue) {
          updates.dueDate = parsedDue.dueDate;
          updates.dueHasTime = parsedDue.dueHasTime;
        }

        // One transaction: lock the tasks, check they're all still in this
        // project, write, then check no task went over the label limit. Any
        // failed check rolls everything back, so it's all or nothing. Bulk
        // calls on the same tasks take the same locks and run in turn.
        const inProject = and(inArray(task.id, ids), eq(task.projectId, ctx.project.id));
        const statements: BatchItem<'pg'>[] = [
          db.select({ id: task.id }).from(task).where(inArray(task.id, ids)).for('update'),
          batchAssert(sql`(select count(*) from ${task} where ${inProject}) = ${ids.length}`),
        ];
        if (Object.keys(updates).length > 0) statements.push(db.update(task).set(updates).where(inProject));
        if (args.removeAssigneeIds?.length) {
          statements.push(
            db.delete(taskAssignee).where(and(inArray(taskAssignee.taskId, ids), inArray(taskAssignee.userId, args.removeAssigneeIds))),
          );
        }
        if (addAssignees.length > 0) {
          statements.push(
            db
              .insert(taskAssignee)
              .values(ids.flatMap((taskId) => addAssignees.map((userId) => ({ taskId, userId }))))
              .onConflictDoNothing(),
          );
        }
        if (removeLabels.size > 0) {
          statements.push(db.delete(taskLabel).where(and(inArray(taskLabel.taskId, ids), inArray(taskLabel.labelId, [...removeLabels]))));
        }
        if (addLabels.length > 0) {
          statements.push(
            db
              .insert(taskLabel)
              .values(ids.flatMap((taskId) => addLabels.map((labelId) => ({ taskId, labelId }))))
              .onConflictDoNothing(),
            batchAssert(
              sql`(select coalesce(max(n), 0) from (select count(*) as n from ${taskLabel} where ${inArray(taskLabel.taskId, ids)} group by ${taskLabel.taskId}) counts) <= ${MAX_LABELS_PER_TASK}`,
            ),
          );
        }
        try {
          await db.batch(statements as [BatchItem<'pg'>, ...BatchItem<'pg'>[]]);
        } catch (error) {
          if (isBatchAssertFailure(error)) {
            return fail(
              `These tasks changed while updating (one moved to another project, or reached ${MAX_LABELS_PER_TASK} labels). ` +
                'Nothing was changed. Check them and try again.',
            );
          }
          throw error;
        }
        for (const taskId of addAssignees.length > 0 ? ids : []) await followQuietly(taskId, addAssignees);

        // History: one entry per task whose column changed, and one per task
        // whose milestone changed (as update_task logs them).
        const moved = args.statusId ? targets.filter((t) => t.statusId !== args.statusId) : [];
        const regrouped = args.milestoneId !== undefined ? targets.filter((t) => t.milestoneId !== args.milestoneId) : [];
        if (moved.length > 0 || regrouped.length > 0) {
          try {
            const [named] =
              regrouped.length > 0 && args.milestoneId
                ? await db.select({ name: milestone.name }).from(milestone).where(eq(milestone.id, args.milestoneId)).limit(1)
                : [];
            const entry = (t: (typeof targets)[number], action: string, extra: Record<string, string> = {}) => ({
              workspaceId: ctx.workspace.id,
              actorId: actor.userId,
              action,
              projectId: ctx.project.id,
              taskId: t.id,
              metadata: { taskTitle: t.title, ...extra },
            });
            await db.insert(activityLog).values([
              ...moved.map((t) => entry(t, 'task.status_changed')),
              ...regrouped.map((t) => entry(t, 'task.milestone_changed', { milestoneName: named?.name ?? '' })),
            ]);
          } catch (error) {
            console.error('[mcp] bulk activity insert failed:', error);
          }
        }

        return ok({
          count: targets.length,
          tasks: targets.map((t) => ({ id: t.id, identifier: formatTaskId(ctx.project.key, t.number), title: t.title })),
        });
      }),
  );

  return server;
}
