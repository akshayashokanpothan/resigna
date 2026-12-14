import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';
import { createConfirmedUser } from './support/users';

/**
 * Phase 9a, the study planner. New workspaces have AI off, so the guide starts from
 * Resigna's built-in template (no network call). The plan saves to study_plans and
 * comes back after a reload.
 */
test.describe('Study planner', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('planner'));
  });

  test('plan a study, starter guide, autosave and reload', async ({ page }) => {
    await page.goto('/projects');
    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByLabel('Name').fill('Planner project');
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.getByRole('tab', { name: /Studies/ }).click();
    await page.getByRole('button', { name: 'New study' }).click();
    const study = page.getByRole('dialog', { name: 'New study' });
    await study.getByLabel('Title').fill('Checkout interviews');
    await study.getByRole('button', { name: 'Create study' }).click();

    // The plan and guide are folded into one line under the sources.
    await page.getByTestId('plan-fold').click();
    await expect(page.getByRole('heading', { name: 'Study plan' })).toBeVisible();
    // The plan is one line until you ask for the details: six interviews for one group.
    const summary = page.getByTestId('plan-summary');
    await expect(summary).toContainText('6 people');
    await page.getByLabel(/Who will you talk to/).fill('Buyers\nBrowsers');
    await expect(summary).toContainText('12 people');

    // A survey needs a count that gives a margin of error instead.
    await page.getByLabel('What are you running?').selectOption('survey');
    await expect(summary).toContainText('194 answers');
    await page.getByLabel('What are you running?').selectOption('interview');
    await expect(summary).toContainText('12 people');

    // The details sit behind Adjust.
    await expect(page.getByTestId('sample-recommended')).toHaveCount(0);
    await page.getByRole('button', { name: 'Adjust' }).click();
    await expect(page.getByTestId('sample-recommended')).toHaveText('12');
    await page.getByRole('button', { name: 'Hide details' }).click();

    // A starter guide is already there, as a collapsed outline.
    await expect(page.getByTestId('guide-summary')).toContainText('questions');
    await expect(page.getByLabel('Section 1 title')).toHaveCount(0);
    await page.getByRole('button', { name: /Expand section 1/ }).click();
    await page.getByLabel('Section 1 title').fill('Welcome and consent (edited)');

    // Changes save by themselves.
    await expect(page.getByTestId('plan-save-state')).toHaveText('All changes saved', {
      timeout: 15_000,
    });

    await page.reload();
    await page.getByTestId('plan-fold').click();
    await expect(page.getByLabel(/Who will you talk to/)).toHaveValue('Buyers\nBrowsers');
    await expect(page.getByTestId('plan-summary')).toContainText('12 people');
    await expect(
      page.getByRole('button', { name: /Expand section 1: Welcome and consent \(edited\)/ }),
    ).toBeVisible();
  });
});
