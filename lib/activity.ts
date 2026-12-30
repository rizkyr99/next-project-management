import { db } from '@/db/drizzle';
import { activityLog } from '@/db/schema';

export type ActivityAction =
  | 'task.created'
  | 'task.title_changed'
  | 'task.description_changed'
  | 'task.status_changed'
  | 'task.priority_changed'
  | 'task.due_date_changed'
  | 'task.start_date_changed'
  | 'task.milestone_changed'
  | 'task.assigned'
  | 'task.unassigned'
  | 'task.comment_added'
  | 'task.file_added'
  | 'task.file_removed'
  | 'task.approval_requested'
  | 'task.approval_withdrawn'
  | 'task.approved'
  | 'task.changes_requested'
  | 'task.deleted'
  | 'task.moved'
  // C2: made internal, or shown to the client again.
  | 'task.visibility_changed'
  | 'project.created'
  | 'project.updated'
  | 'project.deleted'
  | 'project.archived'
  | 'project.restored'
  | 'project.share_link_created'
  | 'project.share_link_disabled'
  | 'member.invited'
  | 'member.joined'
  | 'member.removed'
  | 'member.left'
  | 'member.ownership_transferred'
  | 'member.role_changed';

interface InsertActivityParams {
  workspaceId: string;
  actorId: string;
  action: ActivityAction;
  projectId?: string | null;
  taskId?: string | null;
  metadata?: Record<string, string>;
}

export async function insertActivity(params: InsertActivityParams) {
  try {
    await db.insert(activityLog).values({
      workspaceId: params.workspaceId,
      actorId: params.actorId,
      action: params.action,
      projectId: params.projectId ?? null,
      taskId: params.taskId ?? null,
      metadata: params.metadata,
    });
  } catch (error) {
    // Activity logging is non-critical — don't let it break the main action
    console.error('Failed to insert activity log:', error);
  }
}
