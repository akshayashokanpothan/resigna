import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';
import { createConfirmedUser } from './support/users';

/**
 * Phase 4a, AI suggestions. New workspaces are on the free plan, so this runs
 * on Resigna Basic (the rule-based engine): no model and no cost, but the same
 * pipeline, consent filter, run record and review flow as Claude.
 */

const TRANSCRIPT = `Interviewer: How did booking go?
P01: I wasn't sure it was confirmed, so I called the hospital again.
Interviewer: Anything else?
P01: You can email me at sam.p@example.com about it.`;

test.describe('AI suggestions', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('ai'));
  });

  test('suggest, accept and dismiss evidence, personal data and observations', async ({ page }) => {
    // AI starts off; turn it on.
    await page.goto('/settings?tab=ai');
    await page.getByLabel('Allow AI in this workspace').check();
    await page.getByRole('button', { name: 'Save AI settings' }).click();
    await expect(page.getByText(/AI settings saved|Saved/i).first()).toBeVisible();

    await page.goto('/projects');
    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByLabel('Name').fill('AI booking');
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.getByRole('tab', { name: /Participants/ }).click();
    await page.getByRole('button', { name: 'Add participant' }).click();
    const participant = page.getByRole('dialog', { name: 'Add participant' });
    await participant.getByLabel('Consent granted').check();
    await participant.getByRole('button', { name: 'Add participant' }).click();
    await page.getByRole('tab', { name: /Studies/ }).click();
    await page.getByRole('button', { name: 'New study' }).click();
    const study = page.getByRole('dialog', { name: 'New study' });
    await study.getByLabel('Title').fill('Booking interviews');
    await study.getByRole('button', { name: 'Create study' }).click();

    await page.getByRole('button', { name: 'Add source' }).click();
    const add = page.getByRole('dialog', { name: 'Add source' });
    await add.getByLabel('Transcript or notes').fill(TRANSCRIPT);
    await add.getByLabel('Title').fill('Interview 1');
    await add.getByRole('button', { name: 'Add source' }).click();
    await page.getByRole('link', { name: /Interview 1/ }).click();
    await expect(page.getByTestId('source-reader')).toContainText('called the hospital', {
      timeout: 30_000,
    });

    // The AI bar sits on top of the source text; results open in the review list.
    const bar = page.getByRole('region', { name: 'AI suggestions for this source' });
    await expect(bar.getByText(/Resigna Basic/)).toBeVisible();
    await bar.getByRole('button', { name: 'Find evidence' }).click();
    const panel = page.getByTestId('ai-suggestions');
    // Each run shows its steps in the side panel, then what waits for review.
    const progress = page.getByRole('region', { name: 'AI progress' });
    await expect(progress).toContainText('Checking what AI may read');
    await expect(progress).toContainText('Checking each quote against the source');
    await expect(progress).toContainText('waiting in Suggestions', { timeout: 15_000 });

    // Evidence suggestions cite the exact words, without the speaker label.
    const suggested = panel.getByRole('region', { name: 'Suggested evidence' });
    await expect(
      suggested.getByText("“I wasn't sure it was confirmed, so I called the hospital again.”"),
    ).toBeVisible();
    await expect(page.locator('mark[data-suggested]').first()).toBeVisible();

    // The selector shows one kind at a time. The email is flagged; hiding it
    // from AI keeps the source text as it was.
    const show = panel.getByRole('group', { name: 'Show suggestions' });
    await show.getByRole('button', { name: /Personal data/ }).click();
    await expect(suggested).toBeHidden();
    const pii = panel.getByRole('region', { name: 'Possible personal data' });
    await expect(pii.getByText('sam.p@example.com')).toBeVisible();
    await pii.getByRole('button', { name: 'Hide from AI' }).first().click();
    await expect(pii).toBeHidden();
    // Nothing left in that kind: back to All.
    await expect(suggested).toBeVisible();
    await expect(page.getByTestId('source-reader')).toContainText('sam.p@example.com');

    // Accept one quote, dismiss the other.
    const first = suggested.getByRole('listitem').filter({ hasText: 'called the hospital' });
    await first.getByRole('button', { name: 'Accept' }).click();
    await expect(first).toBeHidden();
    const rest = suggested.getByRole('listitem').first();
    if (await rest.isVisible().catch(() => false)) {
      await rest.getByRole('button', { name: 'Dismiss evidence suggestion' }).click();
    }
    await page.getByRole('tab', { name: /^Evidence/ }).click();
    await expect(
      page.getByRole('list', { name: 'Evidence' }).getByText(/called the hospital again/),
    ).toBeVisible();

    // Observations from accepted evidence; edit one before accepting.
    await page.getByRole('tab', { name: /^Suggestions/ }).click();
    await bar.getByRole('button', { name: 'Suggest observations' }).click();
    const observations = panel.getByRole('region', { name: 'Suggested observations' });
    await expect(observations.getByText(/People run into trouble with/)).toBeVisible();
    await observations.getByRole('button', { name: 'Edit' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Edit observation' });
    await dialog.getByLabel('Observation').fill('Patients call to check their booking');
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog).toBeHidden();
    await expect(observations).toBeHidden();

    await page.goto(page.url().replace(/\/sources\/.*/, '?tab=observations'));
    await expect(
      page
        .getByRole('list', { name: 'Observations' })
        .getByText('Patients call to check their booking'),
    ).toBeVisible();
  });
});
