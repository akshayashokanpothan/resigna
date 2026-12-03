import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';
import { addSourceWithObservations } from './support/research';
import { createConfirmedUser } from './support/users';

/**
 * Phase 5b, research gaps and contradictions. A research question no quote
 * touches becomes a gap card; a theme whose quotes disagree becomes a
 * contradiction card that opens the theme. A second check replaces open
 * cards, and a dismissed one isn't suggested again.
 */

const TRANSCRIPT = `Interviewer: How do reminders work for you?
P01: The reminder email never arrived and that is so frustrating.
Interviewer: Anything good?
P01: I love the reminder text on my phone, it works well.
Interviewer: And then?
P01: I ended up calling the clinic because the reminder was missing.`;

test.describe('Gaps and contradictions', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('gaps'));
  });

  test('finds a research gap and a contradiction, opens and dismisses them', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/settings?tab=ai');
    await page.getByLabel('Allow AI in this workspace').check();
    await page.getByRole('button', { name: 'Save AI settings' }).click();
    await expect(page.getByText(/AI settings saved|Saved/i).first()).toBeVisible();

    await page.goto('/projects');
    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByLabel('Name').fill('Clinic reminders');
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.getByRole('tab', { name: /Participants/ }).click();
    await page.getByRole('button', { name: 'Add participant' }).click();
    const participant = page.getByRole('dialog', { name: 'Add participant' });
    await participant.getByLabel('Consent granted').check();
    await participant.getByRole('button', { name: 'Add participant' }).click();
    await page.getByRole('tab', { name: /Studies/ }).click();
    await page.getByRole('button', { name: 'New study' }).click();
    const study = page.getByRole('dialog', { name: 'New study' });
    await study.getByLabel('Title').fill('Reminder interviews');
    await study
      .getByLabel('Research questions')
      .fill('How do reminders help patients?\nHow do patients pay for visits?');
    await study.getByRole('button', { name: 'Create study' }).click();
    await addSourceWithObservations(page, 'Interview 1', TRANSCRIPT);

    const projectUrl = page.url().replace(/\/sources\/.*/, '');
    await page.goto(`${projectUrl}?tab=themes`);
    await page.getByRole('button', { name: 'Suggest themes' }).click();
    const theme = page.getByRole('region', { name: 'Theme: Reminder' });
    await theme.getByRole('button', { name: 'Accept' }).click({ timeout: 15_000 });
    await expect(theme.getByText(/AI suggestion|Resigna Basic/)).toBeHidden();

    const signals = page.getByRole('region', { name: 'Patterns' });
    await signals.getByRole('button', { name: 'Find gaps' }).click();
    const progress = page.getByRole('region', { name: 'AI progress' }).last();
    await expect(progress).toContainText('Checking each card cites real quotes and themes');
    await expect(progress).toContainText('waiting above the board', { timeout: 15_000 });

    // The question nothing touches.
    const gap = signals.getByRole('listitem', {
      name: 'Research gap: How do patients pay for visits',
    });
    await expect(gap).toContainText('Little evidence yet');
    await expect(gap.getByTestId('pattern-counts')).toHaveText('No quotes yet');
    await expect(gap).toContainText('No accepted quote touches this question yet');
    // The question the quotes do answer isn't a gap.
    await expect(
      signals.getByRole('listitem', { name: 'Research gap: How do reminders help patients' }),
    ).toHaveCount(0);

    // The theme whose quotes disagree.
    const contradiction = signals.getByRole('listitem', { name: 'Contradiction: Reminder' });
    await expect(contradiction).toContainText('Quotes disagree');
    await expect(contradiction).toContainText('1 quote says it works well');
    await contradiction.getByRole('button', { name: /Review evidence/ }).click();
    await expect(
      contradiction.getByRole('list', { name: 'Quotes that show trouble' }),
    ).toContainText('never arrived');
    await expect(
      contradiction.getByRole('list', { name: 'Quotes that say it works well' }),
    ).toContainText('it works well');
    await contradiction.getByRole('button', { name: 'Open theme' }).click();
    await expect(theme).toBeInViewport();

    // Dismissed: gone, and not back after another check. Open cards are replaced, not doubled.
    await gap.getByRole('button', { name: 'Dismiss' }).click();
    await expect(gap).toBeHidden();
    await signals.getByRole('button', { name: 'Find gaps' }).click();
    await expect(progress).toContainText('waiting above the board', { timeout: 15_000 });
    await expect(contradiction).toHaveCount(1);
    await expect(gap).toHaveCount(0);
  });
});
