import { expect, type Page } from '@playwright/test';

/** Adds a pasted source, then accepts all its evidence (and observations) from Resigna Basic. */
export async function addSourceWithObservations(
  page: Page,
  title: string,
  transcript: string,
  { observations: withObservations = true }: { observations?: boolean } = {},
) {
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
  await expect(page.getByTestId('source-reader')).toContainText(
    transcript.split('\n')[1]!.split(': ')[1]!.slice(0, 20),
    {
      timeout: 30_000,
    },
  );

  const bar = page.getByRole('region', { name: 'AI suggestions for this source' });
  await bar.getByRole('button', { name: 'Find evidence' }).click();
  const panel = page.getByTestId('ai-suggestions');
  const evidence = panel.getByRole('region', { name: 'Suggested evidence' });
  await evidence.getByRole('button', { name: /^Accept \d+/ }).click();
  await expect(evidence).toBeHidden();
  if (!withObservations) return;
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
