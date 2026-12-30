'use client';

import { useSearchParams } from 'next/navigation';
import type { ComponentProps } from 'react';
import BoardView from './board-view-client';
import { ListView } from './list-view';
import { TableView } from './table-view';
import { CalendarView } from '@/features/calendar/components/calendar-view';
import { TimelineView } from '@/features/timeline/components/timeline-view';
import { MilestonesView } from '@/features/milestones/components/milestones-view';
import { parseView } from '../view';

/** The page's project data, which each view reads its own subset of. */
type ProjectData = ComponentProps<typeof BoardView>['project'] &
  NonNullable<ComponentProps<typeof ListView>['project']> &
  NonNullable<ComponentProps<typeof TableView>['project']>;

type Props = {
  project: ProjectData;
  commentCountMap: ComponentProps<typeof BoardView>['commentCountMap'];
  workspaceMembers: NonNullable<ComponentProps<typeof ListView>['workspaceMembers']>;
  currentUserId: string;
  /** Changes whenever the data shown changes; remounts the list and table. */
  dataKey: string;
};

/**
 * Renders the view chosen in the URL. Switching is instant: the data is
 * already here, so no server request is made (see ../view.ts).
 */
export function ProjectViews({ project, commentCountMap, workspaceMembers, currentUserId, dataKey }: Props) {
  const view = parseView(useSearchParams().get('view'));

  if (view === 'list') {
    return <ListView key={dataKey} project={project} workspaceMembers={workspaceMembers} currentUserId={currentUserId} />;
  }
  if (view === 'calendar') {
    // Not remounted on new data (unlike the list and table): a remount would
    // cancel a drag in progress. It reconciles its own pending moves.
    return <CalendarView project={project} currentUserId={currentUserId} />;
  }
  if (view === 'timeline') {
    return <TimelineView project={project} currentUserId={currentUserId} />;
  }
  if (view === 'milestones') {
    return <MilestonesView project={project} currentUserId={currentUserId} />;
  }
  if (view === 'table') {
    return <TableView key={dataKey} project={project} workspaceMembers={workspaceMembers} currentUserId={currentUserId} />;
  }
  return <BoardView project={project} commentCountMap={commentCountMap} currentUserId={currentUserId} />;
}
