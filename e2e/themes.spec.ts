import { expect, test, type Page } from '@playwright/test';
import { signIn } from './support/auth';
import { createConfirmedUser } from './support/users';

/**
 * Phase 4b, themes. Resigna Basic groups accepted observations that share
 * words into a suggested theme; a person accepts it, reshapes it and adds
 * their own. The board counts observations, quotes and participants.
 */

const TRANSCRIPT = `Interviewer: How do reminders work for you?
P01: The reminder email never arrived and that is so frustrating.
Interviewer: What would help?
P01: I wish the reminder came by text message instead.
Interviewer: And then?
P01: I ended up calling the clinic because the reminder was missing.`;

const SECOND = `Interviewer: Tell me about booking.
P01: The appointment reminder layout is so confusing.`;

/** Adds a pasted source, then accepts all its evidence and observations from Resigna Basic. */
async function addSourceWithObservations(page: Page, title: string, transcript: string) {
  await page.getByRole('button', { name: 'Add source' }).click();
  const add = page.getByRole('dialog', { name: 'Add source' });
  await add.getByLabel('Transcript or notes').fill(transcript);
  await add.getByLabel('Title').fill(title);
  await add.getByRole('button', { name: 'Add source' }).click();
  await expect(add).toBeHidden();
  await page
    .getByRole('link', { name: new RegExp(title) })
    .first()
    .click();
  await expect(page.getByTestId('source-reader')).toContainText('reminder', {
    timeout: 30_000,
  });

  const bar = page.getByRole('region', { name: 'AI suggestions for this source' });
  await bar.getByRole('button', { name: 'Find evidence' }).click();
  const panel = page.getByTestId('ai-suggestions');
  const evidence = panel.getByRole('region', { name: 'Suggested evidence' });
  await evidence.getByRole('button', { name: 'Accept all' }).click();
  await expect(evidence).toBeHidden();
  await bar.getByRole('button', { name: 'Suggest observations' }).click();
  const observations = panel.getByRole('region', { name: 'Suggested observations' });
  await expect(observations.getByRole('listitem').first()).toBeVisible();
  while (await observations.isVisible().catch(() => false)) {
    const count = await observations.getByRole('button', { name: 'Accept' }).count();
    if (count === 0) break;
    await observations.getByRole('button', { name: 'Accept' }).first().click();
    await expect(observations.getByRole('button', { name: 'Accept' })).toHaveCount(count - 1);
  }
}

test.describe('Themes', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('themes'));
  });

  test('suggest, accept and reshape themes on the board', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/settings?tab=ai');
    await page.getByLabel('Allow AI in this workspace').check();
    await page.getByRole('button', { name: 'Save AI settings' }).click();
    await expect(page.getByText(/AI settings saved|Saved/i).first()).toBeVisible();

    await page.goto('/projects');
    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByLabel('Name').fill('Reminders');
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
    await study.getByRole('button', { name: 'Create study' }).click();

    // Evidence, then observations, from Resigna Basic; accept them all.
    await addSourceWithObservations(page, 'Interview 1', TRANSCRIPT);

    // The Themes board: everything starts unsorted.
    await page.goto(page.url().replace(/\/sources\/.*/, '?tab=themes'));
    const board = page.getByTestId('theme-board');
    const unsorted = board.getByRole('region', { name: 'Unsorted observations' });
    await expect(unsorted).toContainText('3 observations · 3 quotes · 1 of 1 participants');

    await page.getByRole('button', { name: 'Suggest themes' }).click();
    const theme = board.getByRole('region', { name: 'Theme: Reminder' });
    // The run shows its steps as it goes.
    const progress = page.getByRole('region', { name: 'AI progress' });
    await expect(progress).toContainText(
      'Checking each suggestion uses real observations and themes',
    );
    await expect(progress).toContainText('done', { timeout: 15_000 });
    // It holds while the pointer is on it, showing "Reading".
    await progress.hover();
    await expect(progress).toContainText('Reading');
    await expect(progress).not.toContainText(/Closes in/);
    // Then it closes itself after 5 seconds, counting down.
    await page.mouse.move(0, 0);
    await expect(progress).toContainText(/Closes in [1-5]s/);
    await expect(progress).toBeHidden({ timeout: 8_000 });
    await expect(theme.getByText('AI suggestion')).toBeVisible();
    await expect(theme).toContainText('3 observations from P01 mention “reminder”.');
    await expect(theme).toContainText('3 observations · 3 quotes · 1 of 1 participants');
    await expect(unsorted).toContainText('0 observations');
    await theme.getByRole('button', { name: 'Accept' }).click();
    await expect(theme.getByText('AI suggestion')).toBeHidden();
    await expect(page.getByRole('tab', { name: /Themes/ })).toContainText('1');

    // A theme of my own, and a card moved into it with the menu.
    await page.getByRole('button', { name: 'New theme' }).click();
    const dialog = page.getByRole('dialog', { name: 'New theme' });
    await dialog.getByLabel('Theme name').fill('Text messages');
    await dialog.getByRole('button', { name: 'Add theme' }).click();
    const mine = board.getByRole('region', { name: 'Theme: Text messages' });
    await expect(mine).toContainText('0 observations');
    await theme.getByRole('button', { name: 'Move observation' }).first().click();
    await page.getByRole('menuitem', { name: 'Move to “Text messages”' }).click();
    await expect(mine).toContainText('1 observation · 1 quote · 1 of 1 participants');
    await expect(theme).toContainText('2 observations');

    // Quotes open from the card, linked to the source.
    await mine.getByRole('button', { name: '1 quote' }).click();
    await expect(mine.getByRole('list', { name: 'Quotes' }).getByRole('link')).toHaveAttribute(
      'href',
      /\/sources\/.+\?evidence=/,
    );

    // The board survives a reload.
    await page.reload();
    await expect(board.getByRole('region', { name: 'Theme: Text messages' })).toContainText(
      '1 observation',
    );

    // A new source later: with themes on the board, the button sorts new observations into them.
    const themesUrl = page.url();
    await page.getByRole('tab', { name: /Studies/ }).click();
    await page.getByRole('link', { name: 'Reminder interviews' }).click();
    await addSourceWithObservations(page, 'Interview 2', SECOND);
    await page.goto(themesUrl);
    await expect(
      page.getByText('sorts new observations into your themes, or suggests new ones.'),
    ).toBeVisible();
    const sort = page.getByRole('button', { name: /^Sort new observations \(\d+\)$/ });
    await expect(sort).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Suggest themes' })).toHaveCount(0);
    await sort.click();
    await expect(progress).toContainText('Sorting new observations');
    await expect(progress).toContainText('suggested into your themes', { timeout: 15_000 });

    // The new observations wait in the existing theme as suggestions; the theme itself is unchanged.
    const reminder = board.getByRole('region', { name: 'Theme: Reminder' });
    const pending = reminder.getByTestId('theme-member-suggestion');
    await expect(pending.first()).toContainText('which the theme is named after');
    const before = await pending.count();
    expect(before).toBeGreaterThan(0);
    // It isn't counted in the theme until someone adds it.
    await expect(reminder).toContainText(
      `2 observations · 2 quotes · 1 of 1 participants · ${before} suggested`,
    );
    await reminder.getByRole('button', { name: 'Add to theme' }).first().click();
    await expect(pending).toHaveCount(before - 1);
    await expect(reminder).toContainText('3 observations');
    if (before > 1) {
      await reminder.getByRole('button', { name: 'Dismiss' }).first().click();
      await expect(pending).toHaveCount(before - 2);
      await expect(unsorted).toContainText('1 observation');
    }
  });
});
