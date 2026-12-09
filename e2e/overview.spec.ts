import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';
import { addSourceWithObservations } from './support/research';
import { createConfirmedUser } from './support/users';

/**
 * Phase 5c, now Home (2 Dec 2026). Home greets, totals the workspace in one
 * line, lists open research signals and suggests next steps from each
 * project's counts. R-Agent answers from the research with cited quotes. An
 * insight shows where it comes from: its themes, then study by study, its sources.
 */

const TRANSCRIPT = `Interviewer: How do reminders work for you?
P01: The reminder email never arrived and that is so frustrating.
Interviewer: Anything good?
P01: I love the reminder text on my phone, it works well.
Interviewer: And then?
P01: I ended up calling the clinic because the reminder was missing.`;

test.describe('Home and R-Agent', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('overview'));
  });

  test('shows totals, signals, next steps, and where an insight comes from', async ({ page }) => {
    test.setTimeout(150_000);
    // Empty workspace: a way in.
    await page.goto('/overview');
    await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Getting started' })).toBeVisible();
    await expect(page.getByText('Next step: Create a project')).toBeVisible();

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
    await page
      .getByRole('region', { name: 'Patterns' })
      .getByRole('button', { name: 'Find gaps' })
      .click();
    await expect(page.getByRole('region', { name: 'AI progress' }).last()).toContainText(
      'waiting above the board',
      { timeout: 15_000 },
    );

    // Home, from the sidebar.
    await page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', { name: 'Home' })
      .click();
    await expect(page).toHaveURL(/\/overview$/);
    const totals = page.getByRole('definition').first();
    await expect(totals).toHaveText('1');
    const signals = page.getByRole('region', { name: 'Research signals' });
    await expect(
      signals.getByRole('listitem', { name: 'Research gap: How do patients pay for visits' }),
    ).toContainText('Clinic reminders');
    await expect(signals.getByRole('listitem', { name: 'Contradiction: Reminder' })).toBeVisible();
    const steps = page.getByRole('region', { name: 'Suggested next steps' });
    await expect(steps).toContainText('Review 2 cards in Clinic reminders');
    await expect(steps).toContainText('Draft insights from 1 theme in Clinic reminders');

    // R-Agent answers from the research, each quote linked to its source.
    await page.getByLabel('Question for R-Agent').fill('What do people say about reminders?');
    await page.getByLabel('Question for R-Agent').press('Enter');
    await expect(page).toHaveURL(/\/agent$/);
    const answer = page.getByRole('article', {
      name: 'Answer: What do people say about reminders?',
    });
    await expect(answer).toContainText('mention “reminders”');
    await expect(answer.getByRole('region', { name: 'Themes' })).toContainText('Reminder');
    await expect(
      answer.getByRole('region', { name: 'Quotes' }).getByRole('link').first(),
    ).toHaveAttribute('href', /\/sources\/.+\?evidence=/);
    await page.getByLabel('Question for R-Agent').fill('What should I work on next?');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(
      page
        .getByRole('article', { name: 'Answer: What should I work on next?' })
        .getByRole('list', { name: 'Next steps' }),
    ).toContainText('Draft insights from 1 theme in Clinic reminders');
    // ⌘K can hand any question to R-Agent.
    await page.keyboard.press('ControlOrMeta+k');
    await page.getByLabel('Search commands').fill('summarise clinic reminders');
    await page.getByRole('button', { name: /Ask R-Agent: “summarise clinic reminders”/ }).click();
    await expect(
      page.getByRole('article', { name: 'Answer: summarise clinic reminders' }),
    ).toContainText('Clinic reminders has 1 source');

    await page.goto('/overview');

    // A next step leads to the work.
    await steps
      .getByRole('link', { name: 'Draft insights from 1 theme in Clinic reminders' })
      .click();
    await expect(page).toHaveURL(/\?tab=insights$/);
    await page.getByRole('button', { name: 'Draft insights' }).click();
    const card = page
      .getByRole('list', { name: 'Insights' })
      .getByRole('listitem', { name: /^Insight: / });
    await card.getByRole('button', { name: 'Where this comes from' }).click({ timeout: 15_000 });
    const trace = card.getByRole('list', { name: 'Where this comes from' });
    await expect(trace).toContainText('Themes: Reminder');
    const studyRow = trace.getByRole('listitem', { name: 'Study: Reminder interviews' });
    await expect(studyRow).toContainText(/Interview 1 · \d quotes? · P01/);
    await expect(
      studyRow.getByRole('link', { name: 'Study: Reminder interviews' }),
    ).toHaveAttribute('href', /\/studies\//);
  });
});
