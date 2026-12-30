import z from 'zod';

/** Plenty for phases; keeps a project's milestone list readable. */
export const MAX_MILESTONES_PER_PROJECT = 50;

const nameSchema = z
  .string()
  .trim()
  .min(1, 'Give the milestone a name.')
  .max(100, 'Milestone names must be 100 characters or fewer.');

/** A calendar day ("2027-02-11"), or null for no date. */
const dueDateSchema = z.iso.date('Pick a valid date.').nullable();

export const createMilestoneSchema = z.object({
  projectId: z.uuid(),
  name: nameSchema,
  dueDate: dueDateSchema,
});

export const updateMilestoneSchema = z.object({
  milestoneId: z.uuid(),
  name: nameSchema,
  dueDate: dueDateSchema,
});

export const deleteMilestoneSchema = z.object({ milestoneId: z.uuid() });

export const setTaskMilestoneSchema = z.object({
  taskId: z.uuid(),
  milestoneId: z.uuid().nullable(),
});

/** What the browser gets for each milestone. */
export interface MilestoneInfo {
  id: string;
  name: string;
  /** "YYYY-MM-DD", or null. */
  dueDate: string | null;
}
