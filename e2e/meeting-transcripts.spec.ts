import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';
import { createConfirmedUser } from './support/users';

/**
 * Phase 4c, meeting transcripts. A Teams or Otter transcript saved as text
 * ("Name  0:03" above what was said) is read into speaker turns with times,
 * and the person asking the questions is marked as the researcher.
 */

const TEAMS = `Invoice interview

Priya Nair   0:03
Thanks for joining. How do you send invoices?

Arjun Kumar   0:10
I copy last month's one and change the month.

Priya Nair   0:30
What goes wrong?

Arjun Kumar   0:40
Wrong month, wrong amount. It was so embarrassing.

Priya Nair   1:00
And what do you do now?

Arjun Kumar   1:10
I double-check every email before I hit send.
`;

test.describe('Meeting transcripts', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('meeting'));
  });

  test('a Teams transcript keeps its speakers and times', async ({ page }) => {
    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByLabel('Name').fill('Invoicing');
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.getByRole('tab', { name: /Studies/ }).click();
    await page.getByRole('button', { name: 'New study' }).click();
    const study = page.getByRole('dialog', { name: 'New study' });
    await study.getByLabel('Title').fill('Invoice interviews');
    await study.getByRole('button', { name: 'Create study' }).click();
    await expect(page).toHaveURL(/\/studies\/[0-9a-f-]{36}$/);

    await page.getByRole('button', { name: 'Add source' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add source' });
    await dialog.getByRole('tab', { name: 'Upload a file' }).click();
    await expect(dialog).toContainText('Zoom, Google Meet, Teams and Otter transcripts');
    await dialog.locator('input[type="file"]').setInputFiles({
      name: 'teams-transcript.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(TEAMS),
    });
    await dialog.getByRole('button', { name: 'Add source' }).click();
    await expect(dialog).toBeHidden();
    await page
      .getByRole('link', { name: /teams-transcript/ })
      .first()
      .click();

    const reader = page.getByTestId('source-reader');
    await expect(reader).toContainText('Arjun Kumar: I copy last month', { timeout: 30_000 });
    // The "Name  0:03" header lines are gone; times show beside each turn.
    await expect(reader).not.toContainText('Arjun Kumar   0:10');
    await expect(reader).toContainText('0:10');

    await page.getByRole('tab', { name: /Speakers/ }).click();
    await expect(page.getByLabel('Priya Nair')).toHaveValue('__researcher__');
    await expect(page.getByLabel('Arjun Kumar')).toHaveValue('');
  });
});
