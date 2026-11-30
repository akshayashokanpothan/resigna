import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './support/auth';
import { createConfirmedUser } from './support/users';

/**
 * Phase 3, structured research: sources are read into speaker turns, a
 * researcher saves evidence and observations from the text, tags them, and can
 * go from an observation to its evidence and source, and from a participant to
 * everything they said.
 */

const TRANSCRIPT = `Session 3, booking interview

Interviewer: How did booking your appointment go?
P01: I wasn't sure it was confirmed, so I called the hospital again.
Interviewer: What would have helped?
P01: A text message straight away.`;

const QUOTE = "I wasn't sure it was confirmed, so I called the hospital again.";

const fixture = (name: string) =>
  readFileSync(join(__dirname, '..', 'modules/research/extraction/__fixtures__', name));

async function setUpStudy(page: Page) {
  await page.getByRole('button', { name: 'New project' }).first().click();
  await page.getByLabel('Name').fill('Clinic booking');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('heading', { name: 'Clinic booking' })).toBeVisible();

  // A participant first, so the transcript's "P01" speaker is matched to them.
  await page.getByRole('tab', { name: /Participants/ }).click();
  await page.getByRole('button', { name: 'Add participant' }).click();
  const participant = page.getByRole('dialog', { name: 'Add participant' });
  await participant.getByLabel('Consent granted').check();
  await participant.getByRole('button', { name: 'Add participant' }).click();
  await expect(
    page.getByRole('list', { name: 'Participants' }).getByRole('link', { name: 'P01' }),
  ).toBeVisible();

  await page.getByRole('tab', { name: /Studies/ }).click();
  await page.getByRole('button', { name: 'New study' }).click();
  const study = page.getByRole('dialog', { name: 'New study' });
  await study.getByLabel('Title').fill('Booking interviews');
  await study.getByRole('button', { name: 'Create study' }).click();
  await expect(page).toHaveURL(/\/studies\/[0-9a-f-]{36}$/);
}

/** Selects an exact phrase inside the source reader, as a person dragging over it would. */
async function selectInReader(page: Page, phrase: string) {
  const reader = page.getByTestId('source-reader');
  await reader.evaluate((root, text) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const at = node.textContent?.indexOf(text) ?? -1;
      if (at >= 0) {
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + text.length);
        const sel = window.getSelection()!;
        sel.removeAllRanges();
        sel.addRange(range);
        root.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        return;
      }
    }
    throw new Error(`phrase not found: ${text}`);
  }, phrase);
}

test.describe('structured research', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('structured'));
  });

  test('turns, evidence, observation, tag and traceability both ways', async ({ page }) => {
    await setUpStudy(page);

    await page.getByRole('button', { name: 'Add source' }).click();
    const add = page.getByRole('dialog', { name: 'Add source' });
    await add.getByLabel('Transcript or notes').fill(TRANSCRIPT);
    await add.getByLabel('Title').fill('Booking interview 3');
    await add.getByRole('button', { name: 'Add source' }).click();
    await expect(add).toBeHidden();

    await page.getByRole('link', { name: /Booking interview 3/ }).click();
    const reader = page.getByTestId('source-reader');
    await expect(reader).toContainText(QUOTE, { timeout: 30_000 });

    // Speakers were found and P01 matched to the participant.
    await page.getByRole('tab', { name: /Speakers/ }).click();
    await expect(page.getByLabel('P01')).toHaveValue(/[0-9a-f-]{36}/);
    await expect(page.getByLabel('Interviewer')).toHaveValue('__researcher__');

    // Save a quote as evidence.
    await selectInReader(page, QUOTE);
    await page
      .getByRole('toolbar', { name: 'Selected text' })
      .getByRole('button', { name: 'Save as evidence' })
      .click();
    const evidence = page.getByRole('list', { name: 'Evidence' });
    await expect(evidence.getByText(`“${QUOTE}”`)).toBeVisible();
    await expect(reader.locator('mark', { hasText: 'called the hospital again' })).toBeVisible();

    // Tag it.
    await evidence.getByRole('button', { name: 'Tag' }).click();
    await evidence.getByLabel('Tag name').fill('Confirmation');
    await evidence.getByLabel('Tag name').press('Enter');
    await expect(evidence.getByText('Confirmation')).toBeVisible();

    // An observation from a second selection: the speaker label is left out of the quote.
    await selectInReader(page, 'P01: A text message straight away.');
    await page
      .getByRole('toolbar', { name: 'Selected text' })
      .getByRole('button', { name: 'Add observation' })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Add observation' });
    await expect(dialog.getByText('“A text message straight away.”')).toBeVisible();
    await dialog.getByLabel('Observation').fill('Patients want instant confirmation');
    await dialog.getByLabel(/Kind/).selectOption('need');
    await dialog.getByRole('button', { name: 'Add observation' }).click();
    await expect(dialog).toBeHidden();

    // Evidence → where it's used.
    const textEvidence = evidence.getByRole('listitem').filter({ hasText: 'A text message' });
    await textEvidence.getByRole('button', { name: 'Where it’s used' }).click();
    await expect(
      textEvidence.getByText(/Observation.*Patients want instant confirmation/),
    ).toBeVisible();

    // Observation → evidence → source, with the quote focused.
    await page.goto(page.url().replace(/\/sources\/.*/, '?tab=observations'));
    const observations = page.getByRole('list', { name: 'Observations' });
    await expect(observations.getByText('Patients want instant confirmation')).toBeVisible();
    await observations.getByRole('link', { name: /A text message straight away/ }).click();
    await expect(page).toHaveURL(/\/sources\/[0-9a-f-]{36}\?evidence=/);
    await expect(page.locator('mark', { hasText: 'A text message straight away.' })).toBeVisible();

    // Participant profile → everything P01 said.
    await page.goto(page.url().replace(/\/sources\/.*/, '?tab=participants'));
    await page.getByRole('link', { name: 'P01' }).click();
    await expect(page.getByRole('heading', { name: 'P01' })).toBeVisible();
    await expect(page.getByText(`“${QUOTE}”`)).toBeVisible();
    await expect(page.getByText('“A text message straight away.”')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Booking interviews' })).toBeVisible();
  });

  test('Word, PDF, subtitles and CSV are read to ready', async ({ page }) => {
    await setUpStudy(page);
    const files = [
      {
        name: 'interview.docx',
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        expect: 'so I called again.',
      },
      { name: 'report.pdf', mime: 'application/pdf', expect: 'Reminders reduce no-shows.' },
      {
        name: 'interview.vtt',
        mime: 'text/vtt',
        expect: "P04: I wasn't sure it was confirmed, so I called the hospital again.",
      },
      { name: 'survey.csv', mime: 'text/csv', expect: 'Why?: The form kept timing out' },
    ];
    const studyUrl = page.url();
    for (const file of files) {
      await page.goto(studyUrl);
      await page.getByRole('button', { name: 'Add source' }).click();
      const dialog = page.getByRole('dialog', { name: 'Add source' });
      await dialog.getByRole('tab', { name: 'Upload a file' }).click();
      await dialog.locator('input[type="file"]').setInputFiles({
        name: file.name,
        mimeType: file.mime,
        buffer: fixture(file.name),
      });
      await dialog.getByRole('button', { name: 'Add source' }).click();
      await expect(dialog).toBeHidden();
      await page
        .getByRole('link', { name: new RegExp(file.name.split('.')[0]!) })
        .first()
        .click();
      await expect(page.getByTestId('source-reader')).toContainText(file.expect, {
        timeout: 30_000,
      });
      await page.waitForURL(/\/sources\//);
    }
  });

  test('Settings: AI is off by default and can be turned on', async ({ page }) => {
    await page.goto('/settings');
    await page
      .getByRole('navigation', { name: 'Settings' })
      .getByRole('link', { name: 'AI' })
      .click();
    const toggle = page.getByRole('switch', { name: 'Allow AI in this workspace' });
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await toggle.click();
    await page.getByRole('button', { name: 'Save AI settings' }).click();
    await expect(page.getByText('AI settings saved')).toBeVisible();
    await page.reload();
    await page
      .getByRole('navigation', { name: 'Settings' })
      .getByRole('link', { name: 'AI' })
      .click();
    await expect(page.getByRole('switch', { name: 'Allow AI in this workspace' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });
});
