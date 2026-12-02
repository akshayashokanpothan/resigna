import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';
import { createConfirmedUser } from './support/users';

const SHOTS = process.env.E2E_SCREENSHOTS;

test.describe('delete a project', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('trash'));
  });

  test('archive, type the phrase, delete to the trash, then restore', async ({ page }) => {
    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByLabel('Name').fill('Mentors - LMS');
    await page.getByRole('button', { name: 'Create project' }).click();
    await expect(page.getByRole('heading', { name: 'Mentors - LMS' })).toBeVisible();

    // Delete is only offered once the project is archived.
    await expect(page.getByRole('button', { name: 'Delete project' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Archive project' }).click();
    await expect(page.getByText('This project is archived')).toBeVisible();
    await page.getByRole('button', { name: 'Delete project' }).click();

    const dialog = page.getByRole('dialog', { name: 'Delete project' });
    await expect(dialog.getByText('Delete Mentors - LMS', { exact: true })).toBeVisible();
    const box = dialog.getByRole('textbox', { name: 'Confirmation' });
    const confirm = dialog.getByRole('button', { name: 'Delete project' });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/1-delete-dialog-empty.png` });

    await expect(confirm).toBeDisabled();
    await box.fill('Delete mentors - lms');
    await expect(confirm).toBeDisabled();
    await box.press('Enter');
    await expect(dialog).toBeVisible();

    // Spaces around it and "delete" in any case are fine; the name must be exact.
    await box.fill('  delete Mentors - LMS ');
    await expect(confirm).toBeEnabled();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-delete-dialog-ready.png` });
    await box.press('Enter');

    await expect(page).toHaveURL(/\/projects\?view=trash$/);
    const trash = page.getByRole('list', { name: 'Deleted projects' });
    await expect(trash.getByText('Mentors - LMS')).toBeVisible();
    await expect(trash.getByText('In 30 days', { exact: true })).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/3-trash.png` });

    await page.getByRole('tab', { name: /All projects/ }).click();
    await expect(page.getByText('No projects yet')).toBeVisible();

    await page.getByRole('tab', { name: /Trash/ }).click();
    await trash.getByRole('button', { name: 'Restore' }).click();
    await expect(page.getByText('Trash is empty')).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/4-trash-empty.png` });

    await page.getByRole('tab', { name: /Archived/ }).click();
    await expect(
      page.getByRole('list', { name: 'Projects' }).getByText('Mentors - LMS'),
    ).toBeVisible();
  });

  test('an active project does not offer delete', async ({ page }) => {
    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByLabel('Name').fill('Still running');
    await page.getByRole('button', { name: 'Create project' }).click();
    await expect(page.getByRole('heading', { name: 'Still running' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Delete project' })).toHaveCount(0);
  });
});
