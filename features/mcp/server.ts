import 'server-only';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, max, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db/drizzle';
import {
  checklistItem,
  comment,
  label,
  member,
  project,
  projectGuest,
  task,
  taskAssignee,
  taskLabel,
  taskStatus,
  user as userTable,
  workspace,
} from '@/db/schema';
import { MAX_CHECKLIST_ITEMS } from '@/features/checklists/schema';
import { PRIORITIES, PRIORITY_RANK } from '@/features/tasks/priority';
import { dueGroupInZone, isValidTimeZone } from '@/features/tasks/due-groups';
import { searchWorkspaceForUser } from '@/features/search/query';
import { MAX_DESCRIPTION_LENGTH } from '@/features/tasks/schema';
import { formatTaskId, parseTaskIdentifier } from '@/features/tasks/identifier';
import { insertActivity } from '@/lib/activity';
import { AuthzError, assertStatusInProject, assertWorkspaceMembers, type Role } from '@/lib/authz';
import { followQuietly } from '@/lib/followers';
import { RateLimitError, enforceRateLimit } from '@/lib/rate-limit';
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
    if (error instanceof z.ZodError) return fail(error.issues[0]?.message ?? 'Invalid arguments.');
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
        'Get a project with its status columns (needed for statusId), workspace labels, and assignable team members.',
      inputSchema: {
        projectId: z.uuid().describe('Project UUID'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ projectId }) =>
      runTool(async () => {
        const ctx = await requireProjectAccessForUser(actor.userId, projectId, { allowGuests: true });

        const [statuses, labels, members] = await Promise.all([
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
        ]);

        return ok({
          project: ctx.project,
          workspace: ctx.workspace,
          statuses,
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
      description: 'List tasks in a project with optional status, priority, assignee, or text search filters.',
      inputSchema: {
        projectId: z.uuid().describe('Project UUID'),
        statusId: z.uuid().optional().describe('Filter by status column UUID'),
        priority: z.enum(PRIORITIES).optional().describe('Filter by priority'),
        assigneeId: z.string().min(1).max(64).optional().describe('Filter by assigned user ID'),
        query: z.string().trim().max(200).optional().describe('Case-insensitive substring match on title/description'),
        limit: z.number().int().min(1).max(200).optional().default(100).describe('Max tasks to return (default 100)'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ projectId, statusId, priority, assigneeId, query, limit }) =>
      runTool(async () => {
        const ctx = await requireProjectAccessForUser(actor.userId, projectId, { allowGuests: true });

        const conditions = [eq(task.projectId, ctx.project.id)];
        if (ctx.role === 'guest') conditions.push(eq(task.internal, false));
        if (statusId) conditions.push(eq(task.statusId, statusId));
        if (priority) conditions.push(eq(task.priority, priority));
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
      inputSchema: {
        taskId: z.uuid().optional().describe('Task UUID'),
        identifier: z.string().trim().max(20).optional().describe('Task identifier shown in Tide, e.g. "NP-12"'),
        workspaceId: z.uuid().optional().describe('Narrows identifier lookup to one workspace'),
        workspaceSlug: z.string().min(1).optional().describe('Narrows identifier lookup to one workspace'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ taskId: taskIdInput, identifier, workspaceId, workspaceSlug }) =>
      runTool(async () => {
        if (!taskIdInput === !identifier) {
          return fail('Provide exactly one of taskId or identifier.');
        }
        let taskId = taskIdInput;
        if (identifier) {
          const resolved = await resolveTaskIdentifier(actor.userId, identifier, { workspaceId, workspaceSlug });
          if ('error' in resolved) return fail(resolved.error);
          taskId = resolved.taskId;
        }
        const ctx = await requireTaskAccessForUser(actor.userId, taskId!, { allowGuests: true });

        const [statusRow, assignees, labels, checklist, comments] = await Promise.all([
          db
            .select({ id: taskStatus.id, name: taskStatus.name })
            .from(taskStatus)
            .where(eq(taskStatus.id, ctx.task.statusId))
            .limit(1),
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
        'Update a task’s title, description, status column, priority, startDate, dueDate, visibility, or assignees.',
      inputSchema: {
        taskId: z.uuid().describe('Task UUID'),
        title: z.string().trim().min(1).max(255).optional(),
        description: z.string().trim().max(MAX_DESCRIPTION_LENGTH).nullable().optional(),
        statusId: z.uuid().optional(),
        priority: z.enum(PRIORITIES).optional(),
        startDate: z.string().nullable().optional().describe('YYYY-MM-DD or null to clear'),
        dueDate: z.string().nullable().optional().describe('YYYY-MM-DD, ISO-8601 timestamp, or null to clear'),
        dueHasTime: z.boolean().optional(),
        internal: z.boolean().optional(),
        assigneeIds: z.array(z.string().min(1).max(64)).max(50).optional().describe('Replaces current assignees'),
      },
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    async (args) =>
      runTool(async () => {
        const ctx = await requireTaskAccessForUser(actor.userId, args.taskId);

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

        if (Object.keys(updates).length === 0 && args.assigneeIds === undefined) {
          return fail('Provide at least one field to update.');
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
      description: 'Post a comment on a task (team comments default to internal; guest comments are client-visible).',
      inputSchema: {
        taskId: z.uuid().describe('Task UUID'),
        body: z.string().trim().min(1).max(2000).describe('Comment body (Markdown supported)'),
        clientVisible: z.boolean().optional().default(false).describe('Whether client guests can see this comment'),
      },
      annotations: { destructiveHint: false },
    },
    async ({ taskId, body, clientVisible }) =>
      runTool(async () => {
        const ctx = await requireTaskAccessForUser(actor.userId, taskId, { allowGuests: true });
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

  return server;
}
