import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';
import { createConfirmedUser } from './support/users';

/**
 * Phase 4c, on-device transcription. A recording is transcribed in the
 * browser step by step; only the transcript is saved, with times.
 * Tests use a small speech model served from public/models.
 */

test.describe('Transcribe a recording', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('transcribe'));
  });

  test('transcribes on this device and saves only the transcript', async ({ page }) => {
    test.setTimeout(180_000);
    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByLabel('Name').fill('Invoicing');
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.getByRole('tab', { name: /Studies/ }).click();
    await page.getByRole('button', { name: 'New study' }).click();
    const study = page.getByRole('dialog', { name: 'New study' });
    await study.getByLabel('Title').fill('Invoice interviews');
    await study.getByRole('button', { name: 'Create study' }).click();
    await expect(page).toHaveURL(/\/studies\/[0-9a-f-]{36}$/);

    // Recordings never go up to storage.
    const uploads: string[] = [];
    page.on('request', (r) => {
      if (r.method() !== 'GET' && /\.mp3/.test(r.url())) uploads.push(r.url());
    });

    await page.getByRole('button', { name: 'Add source' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add source' });
    await dialog.getByRole('tab', { name: 'Transcribe a recording' }).click();
    await expect(dialog).toContainText('The recording is never uploaded');

    // Adding before transcribing explains what's missing.
    await dialog.getByRole('button', { name: 'Add source' }).click();
    await expect(dialog).toContainText('Choose a recording to transcribe');

    await dialog.locator('input#source-recording').setInputFiles({
      name: 'interview-recording.mp3',
      mimeType: 'audio/mpeg',
      buffer: readFileSync(join(__dirname, 'fixtures', 'interview-recording.mp3')),
    });
    await expect(dialog.getByLabel('Title')).toHaveValue(/interview recording/i);
    await expect(dialog).not.toContainText('Give the source a title');
    await dialog.getByRole('button', { name: 'Transcribe on this device' }).click();

    const progress = dialog.getByRole('region', { name: 'Transcription progress' });
    await expect(progress).toContainText('Reading the recording');
    await expect(progress).toContainText('of audio, read on this device');
    await expect(progress).toContainText('The recording never left this device', {
      timeout: 120_000,
    });
    await expect(progress).toContainText('Transcribing on this device');

    await dialog.getByRole('button', { name: 'Add source' }).click();
    await expect(dialog).toBeHidden();
    await page
      .getByRole('link', { name: /interview recording/i })
      .first()
      .click();

    const reader = page.getByTestId('source-reader');
    await expect(reader).toContainText(/invoice/i, { timeout: 30_000 });
    await expect(reader).toContainText(/afternoon/i);
    // Each sentence keeps its time.
    await expect(reader).toContainText('0:00');
    await expect(page.getByText('interview-recording.vtt')).toBeVisible();
    expect(uploads).toEqual([]);
  });
});
