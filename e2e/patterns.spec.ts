import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';
import { addSourceWithObservations } from './support/research';
import { createConfirmedUser } from './support/users';

/**
 * Phase 4, pattern cards. Resigna Basic finds a topic that comes up in two
 * sources; the card counts sources and people, opens its quotes, and turns
 * into a theme. A topic that has a card isn't suggested again.
 */

const FIRST = `Interviewer: How do you get paid?
P01: Chasing every invoice is so frustrating.
Interviewer: Anything else?
P01: I wish the invoice reminder was automatic.`;

const SECOND = `Interviewer: Tell me about billing.
P01: Sending the invoice twice is a real problem for me.`;

test.describe('Pattern cards', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('patterns'));
  });

  test('finds a pattern across sources and makes a theme of it', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/settings?tab=ai');
    await page.getByLabel('Allow AI in this workspace').check();
    await page.getByRole('button', { name: 'Save AI settings' }).click();
    await expect(page.getByText(/AI settings saved|Saved/i).first()).toBeVisible();

    await page.goto('/projects');
    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByLabel('Name').fill('Freelancer payments');
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.getByRole('tab', { name: /Participants/ }).click();
    await page.getByRole('button', { name: 'Add participant' }).click();
    const participant = page.getByRole('dialog', { name: 'Add participant' });
    await participant.getByLabel('Consent granted').check();
    await participant.getByRole('button', { name: 'Add participant' }).click();
    await page.getByRole('tab', { name: /Studies/ }).click();
    await page.getByRole('button', { name: 'New study' }).click();
    const study = page.getByRole('dialog', { name: 'New study' });
    await study.getByLabel('Title').fill('Invoice interviews');
    await study.getByRole('button', { name: 'Create study' }).click();
    await expect(page).toHaveURL(/\/studies\/[0-9a-f-]{36}$/);
    const studyUrl = page.url();

    await addSourceWithObservations(page, 'Interview 1', FIRST);
    await page.goto(studyUrl);
    await addSourceWithObservations(page, 'Interview 2', SECOND, { observations: false });
    await page.goto(page.url().replace(/\/sources\/.*/, '?tab=themes'));

    const patterns = page.getByRole('region', { name: 'Patterns' });
    await expect(patterns).toContainText('looks for topics that come up in two or more sources');
    await patterns.getByRole('button', { name: 'Find patterns' }).click();
    const progress = page.getByRole('region', { name: 'AI progress' });
    await expect(progress).toContainText(
      'Checking each pattern rests on quotes from two or more sources',
    );
    await expect(progress).toContainText('waiting above the board', { timeout: 15_000 });

    const card = patterns.getByRole('listitem', { name: 'Pattern: invoice' });
    await expect(card).toContainText('Potential pattern detected');
    await expect(card.getByTestId('pattern-counts')).toHaveText(
      'Found in 2 of 2 sources · 1 of 1 participant',
    );
    await expect(card).toContainText('across 2 interviews mention “invoice”.');
    await card.getByRole('button', { name: /Review evidence/ }).click();
    const quotes = card.getByRole('list', { name: 'Quotes that show it' });
    await expect(quotes).toContainText('Sending the invoice twice');
    await expect(quotes.getByRole('link').first()).toHaveAttribute(
      'href',
      /\/sources\/.+\?evidence=/,
    );
    await expect(card.getByRole('link', { name: 'Investigate' })).toHaveAttribute(
      'href',
      '/research?q=invoice',
    );

    // Grid is the default; List shows the same card as one line, and the choice sticks.
    await patterns.getByRole('button', { name: 'List' }).click();
    await expect(patterns.getByRole('button', { name: 'List' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(card.getByTestId('pattern-counts')).toHaveText(
      'Found in 2 of 2 sources · 1 of 1 participant',
    );
    await expect(card.getByRole('link', { name: 'Investigate' })).toBeVisible();
    await page.reload();
    // The cards are folded into one line after a reload; open them to see the view choice.
    await patterns.getByRole('button', { name: /suggestions? to review/ }).click();
    await expect(patterns.getByRole('button', { name: 'List' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await patterns.getByRole('button', { name: 'Grid' }).click();

    await card.getByRole('button', { name: 'Create theme' }).click();
    await expect(card).toBeHidden();
    const theme = page.getByTestId('theme-board').getByRole('region', { name: 'Theme: Invoice' });
    await expect(theme).toBeVisible();
    await expect(theme).not.toContainText('0 observations');

    // The same topic isn't suggested again.
    await patterns.getByRole('button', { name: 'Find patterns' }).click();
    await expect(progress).toContainText('Saving the cards for your review', { timeout: 15_000 });
    await expect(patterns.getByRole('listitem', { name: 'Pattern: invoice' })).toHaveCount(0);
  });
});
