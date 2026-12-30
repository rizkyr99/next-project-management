'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { MilestoneInfo } from './schema';

const MilestonesContext = createContext<MilestoneInfo[]>([]);

/**
 * The project's milestones, for the views, the task sheet and the filters.
 * Outside a project page (or on a plan without milestones) it's empty, so
 * those controls simply don't show.
 */
export function ProjectMilestones({
  milestones,
  children,
}: Readonly<{ milestones: MilestoneInfo[]; children: ReactNode }>) {
  return <MilestonesContext.Provider value={milestones}>{children}</MilestonesContext.Provider>;
}

export function useProjectMilestones() {
  return useContext(MilestonesContext);
}
