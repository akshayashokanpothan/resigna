import { expect, test, type Page } from '@playwright/test';
import { signIn } from './support/auth';
import { addSourceWithObservations } from './support/research';
import { createConfirmedUser } from './support/users';

/**
 * Phase 5a, connected knowledge. Two projects find the same thing; a theme
 * and an insight in one show the theme in the other as related, say which
 * words they share, and link to it.
 */

const TRANSCRIPT = `Interviewer: How do reminders work for you?
P01: The reminder email never arrived and that is so frustrating.
Interviewer: What would help?
P01: I wish the reminder came by text message instead.
Interviewer: And then?
P01: I ended up calling the clinic because the reminder was missing.`;

async function projectWithTheme(page: Page, name: string) {
  await page.goto('/projects');
  await page.getByRole('button', { name: 'New project' }).first().click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.getByRole('tab', { name: /Participants/ }).click();
  await page.getByRole('button', { name: 'Add participant' }).click();
  const participant = page.getByRole('dialog', { name: 'Add participant' });
  await participant.getByLabel('Consent granted').check();
  await participant.getByRole('button', { name: 'Add participant' }).click();
  await page.getByRole('tab', { name: /Studies/ }).click();
  await page.getByRole('button', { name: 'New study' }).click();
  const study = page.getByRole('dialog', { name: 'New study' });
  await study.getByLabel('Title').fill(`${name} interviews`);
  await study.getByRole('button', { name: 'Create study' }).click();
  await addSourceWithObservations(page, 'Interview 1', TRANSCRIPT);
  const projectUrl = page.url().replace(/\/sources\/.*/, '');
  await page.goto(`${projectUrl}?tab=themes`);
  await page.getByRole('button', { name: 'Suggest themes' }).click();
  const theme = page.getByRole('region', { name: 'Theme: Reminder' });
  await theme.getByRole('button', { name: 'Accept' }).click({ timeout: 15_000 });
  await expect(theme.getByText(/AI suggestion|Resigna Basic/)).toBeHidden();
  return projectUrl;
}

test.describe('Related across projects', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('related'));
  });

  test('a theme and an insight show related research in another project', async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto('/settings?tab=ai');
    await page.getByLabel('Allow AI in this workspace').check();
    await page.getByRole('button', { name: 'Save AI settings' }).click();
    await expect(page.getByText(/AI settings saved|Saved/i).first()).toBeVisible();

    const first = await projectWithTheme(page, 'Clinic app');
    const second = await projectWithTheme(page, 'Pharmacy app');

    // From the theme's menu: the theme in the other project, with the shared word.
    const theme = page.getByRole('region', { name: 'Theme: Reminder' });
    await theme.getByRole('button', { name: 'Actions for theme Reminder' }).click();
    await page.getByRole('menuitem', { name: 'Related elsewhere' }).click();
    const dialog = page.getByRole('dialog', { name: 'Related to “Reminder”' });
    const row = dialog.getByRole('listitem', { name: 'Related theme: Reminder' });
    await expect(row).toContainText('Clinic app');
    await expect(row).toContainText('Both mention “reminder”');
    await expect(row.getByRole('link')).toHaveAttribute(
      'href',
      new RegExp(`^${new URL(first).pathname}\\?tab=themes#theme-`),
    );

    // It opens the other project on its Themes tab.
    await row.getByRole('link').click();
    await expect(page).toHaveURL(new RegExp(`${new URL(first).pathname}\\?tab=themes#theme-`));
    await expect(page.getByRole('region', { name: 'Theme: Reminder' })).toBeVisible();

    // An accepted insight shows the same, under "Related elsewhere".
    await page.goto(`${second}?tab=insights`);
    await page.getByRole('button', { name: 'Draft insights' }).click();
    const card = page.getByRole('list', { name: 'Insights' }).getByRole('listitem', {
      name: /^Insight: /,
    });
    await card.getByRole('button', { name: 'Accept' }).click({ timeout: 15_000 });
    await expect(card.getByText(/AI suggestion|Resigna Basic/)).toBeHidden();
    await card.getByRole('button', { name: 'Related elsewhere' }).click();
    const related = card.getByRole('list', { name: 'Related research' });
    await expect(related.getByRole('listitem', { name: 'Related theme: Reminder' })).toHaveCount(2);
    await expect(related).toContainText('This project');
    await expect(related).toContainText('Clinic app');
  });
});
