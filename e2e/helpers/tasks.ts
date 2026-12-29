import { expect, type Page } from '@playwright/test';

/**
 * Adds a task through the real "Add task" form at the bottom of a column.
 * New projects start empty (P4.3), so specs create the tasks they need.
 */
export async function addTask(page: Page, column: string, title: string) {
  const col = page.getByTestId(`column-${column}`);
  await col.getByRole('button', { name: 'Add task' }).click();
  await col.getByPlaceholder('Task Name').fill(title);
  await col.getByPlaceholder('Task Name').press('Enter');
  await expect(page.getByRole('button', { name: `Open task ${title}` })).toBeVisible({ timeout: 15000 });
}

/**
 * A task's row in the list view. Its button is named with the task's
 * identifier first ("WEB-3 Fix login bug"), so match the title after it.
 */
export function listRow(page: Page, title: string) {
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return page.getByRole('button', { name: new RegExp(`^[A-Z][A-Z0-9]*-\\d+ ${escaped}$`) });
}
