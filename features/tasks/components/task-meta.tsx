import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { priorityConfig, type Priority } from '../priority';
import type { LabelInfo } from '@/features/labels/schema';
import type { ChecklistItemInfo } from '@/features/checklists/schema';
import type { ApprovalState } from '@/features/approvals/states';
import type { TaskFile } from '@/features/attachments/types';

export { priorityConfig, type Priority };

export interface Person {
  id: string;
  name: string;
  email?: string;
  image?: string | null;
  /** Workspace role, where known (guests are clients). */
  role?: string;
}

/** The task shape the board, the card and the detail sheet share. */
export interface TaskData {
  id: string;
  /** Sequential per-project number (1, 2, 3…). */
  number?: number;
  /** Human-readable task code (e.g. "NP-1"), formatted from project.key + number. */
  identifier?: string | null;
  title: string;
  description?: string | null;
  priority: Priority;
  dueDate?: Date | null;
  /** The due date includes a time of day. */
  dueHasTime?: boolean;
  /** B4: when work starts, as a calendar day ("YYYY-MM-DD"). */
  startDate?: string | null;
  /** The project milestone it counts toward, if any. */
  milestoneId?: string | null;
  labels?: { label: LabelInfo }[];
  checklist?: ChecklistItemInfo[];
  assignees: { user: Person }[];
  /** The latest approval round's state (C3), if it was ever asked for. */
  approval?: ApprovalState | null;
  /** The task's Files list (B3), already filtered to what the viewer may see. */
  files?: TaskFile[];
  /** C2: the team's own task, hidden from the client. Never sent to a guest. */
  internal?: boolean;
  /** Client-only: just added, still being saved. Not openable or draggable yet. */
  pending?: boolean;
}

export function getInitials(source: string) {
  return source
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function PersonAvatar({
  person,
  className,
  fallbackClassName,
}: {
  person: Person;
  className?: string;
  fallbackClassName?: string;
}) {
  const label = person.name || person.email || 'U';
  return (
    <Avatar className={className}>
      {person.image ? <AvatarImage src={person.image} alt={label} /> : null}
      <AvatarFallback className={cn('text-[10px]', fallbackClassName)}>
        {getInitials(label) || 'U'}
      </AvatarFallback>
    </Avatar>
  );
}

