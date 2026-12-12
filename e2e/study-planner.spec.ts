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

  test('plan a study, start a guide from a template, save and reload', async ({ page }) => {
    await page.goto('/projects');
    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByLabel('Name').fill('Planner project');
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.getByRole('tab', { name: /Studies/ }).click();
    await page.getByRole('button', { name: 'New study' }).click();
    const study = page.getByRole('dialog', { name: 'New study' });
    await study.getByLabel('Title').fill('Checkout interviews');
    await study.getByRole('button', { name: 'Create study' }).click();
    await page.getByRole('link', { name: /Checkout interviews/ }).click();

    await expect(page.getByRole('heading', { name: 'Study plan' })).toBeVisible();
    // Six interviews for one group, scaling with groups.
    await expect(page.getByTestId('sample-recommended')).toHaveText('6');
    await page.getByLabel(/Who you will reach/).fill('Buyers\nBrowsers');
    await expect(page.getByTestId('sample-recommended')).toHaveText('12');

    // A survey needs a count that gives a margin of error instead.
    await page.getByLabel('Method').selectOption('survey');
    await expect(page.getByTestId('sample-recommended')).toHaveText('194');
    await page.getByLabel('Method').selectOption('interview');

    await page.getByRole('button', { name: 'Start from a template' }).click();
    await expect(page.getByText('Draft ready, not saved yet')).toBeVisible();
    await page.getByRole('button', { name: 'Apply draft' }).click();
    await expect(page.getByTestId('guide-summary')).toContainText('questions');
    await page.getByLabel('Section 1 title').fill('Welcome and consent (edited)');

    await page.getByRole('button', { name: 'Save plan' }).click();
    await expect(page.getByText('Plan saved')).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Section 1 title')).toHaveValue('Welcome and consent (edited)');
    await expect(page.getByLabel(/Who you will reach/)).toHaveValue('Buyers\nBrowsers');
    await expect(page.getByTestId('sample-recommended')).toHaveText('12');
  });
});
