import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';
import { addSourceWithObservations } from './support/research';
import { createConfirmedUser } from './support/users';

/**
 * Phase 6c, more templates on the persona engine. Resigna Basic drafts a
 * journey map (stages × lanes), an opportunity map (by priority) and a
 * summary; a report is written by hand, where context lines need no citation
 * but findings do. Every draft waits for the researcher to save it.
 */

const TRANSCRIPT = `Interviewer: How do you handle invoices?
P01: The invoice reminder never arrived and that is so frustrating.
Interviewer: What else?
P01: I always forget to send the invoice, it is a real problem every month.
Interviewer: Anything good?
P01: I usually send the invoice from my phone because I just want it done, and it works well and it is easy.`;

const HMW = 'How might we make “invoice” less of a struggle for people?';

test.describe('Artifact templates', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('templates'));
  });

  test('draft a journey map, opportunity map and summary; write a report', async ({ page }) => {
    test.setTimeout(200_000);
    await page.goto('/settings?tab=ai');
    await page.getByLabel('Allow AI in this workspace').check();
    await page.getByRole('button', { name: 'Save AI settings' }).click();
    await expect(page.getByText(/AI settings saved|Saved/i).first()).toBeVisible();

    await page.goto('/projects');
    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByLabel('Name').fill('Invoicing');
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
    await addSourceWithObservations(page, 'Interview 1', TRANSCRIPT);

    // A theme, an accepted insight and an accepted opportunity with a priority.
    const projectUrl = page.url().replace(/\/sources\/.*/, '');
    await page.goto(`${projectUrl}?tab=themes`);
    await page.getByRole('button', { name: 'Suggest themes' }).click();
    const theme = page.getByRole('region', { name: 'Theme: Invoice' });
    await theme.getByRole('button', { name: 'Accept' }).click({ timeout: 15_000 });
    await expect(theme.getByText(/AI suggestion|Resigna Basic/)).toBeHidden();
    await page.goto(`${projectUrl}?tab=insights`);
    await page.getByRole('button', { name: 'Draft insights' }).click();
    const insight = page
      .getByRole('list', { name: 'Insights' })
      .getByRole('listitem', { name: /^Insight: / });
    await insight.getByRole('button', { name: 'Accept' }).click({ timeout: 15_000 });
    await expect(insight.getByText(/AI suggestion|Resigna Basic/)).toBeHidden();
    const statement = (await insight.getByRole('paragraph').first().textContent())!.trim();
    await page.getByRole('tab', { name: /Opportunities/ }).click();
    await page.getByRole('button', { name: 'Suggest opportunities' }).click();
    const hmw = page
      .getByRole('list', { name: 'Opportunities' })
      .getByRole('listitem', { name: /^Opportunity: How might we/ });
    await hmw.getByRole('button', { name: 'Accept' }).click({ timeout: 15_000 });
    await expect(hmw.getByText(/AI suggestion|Resigna Basic/)).toBeHidden();
    await hmw.getByLabel('Priority').selectOption('now');

    // Journey map: stages across, lanes down; the reminder pain sits "After".
    await page.getByRole('tab', { name: /Artifacts/ }).click();
    await page.getByLabel('Template').selectOption('journey_map');
    await page.getByRole('button', { name: 'Draft journey map' }).click();
    const draft = page.getByRole('region', { name: 'Journey map draft' });
    await expect(draft.getByLabel('Stage 3 name')).toHaveValue('After', { timeout: 15_000 });
    const pains = draft.getByRole('region', { name: 'Edit Pain points' });
    await expect(
      pains.getByRole('textbox', { name: 'Pain points line 1', exact: true }),
    ).toHaveValue('Gets frustrated by “invoice”.');
    await draft.getByLabel('Stage 3 name').fill('Following up');
    await draft.getByRole('button', { name: 'Save journey map' }).click();
    await expect(page).toHaveURL(/\/artifacts\/[0-9a-f-]+$/);
    const journey = page.getByRole('article', { name: /^Journey map: / });
    await expect(journey.getByRole('columnheader', { name: 'Following up' })).toBeVisible();
    await expect(journey.getByRole('cell', { name: 'Pain points, Following up' })).toContainText(
      'Gets frustrated by “invoice”.',
    );
    await expect(
      journey.getByRole('cell', { name: 'Opportunities, Following up' }).getByRole('link', {
        name: `Opportunity: ${HMW}`,
      }),
    ).toHaveAttribute('href', /\?tab=opportunities#opportunity-/);
    await expect(journey.getByRole('note')).toHaveCount(0);

    // Opportunity map: themes across, priorities down; the opportunity sits at Now × Invoice.
    await page.goto(`${projectUrl}?tab=artifacts`);
    await page.getByLabel('Template').selectOption('opportunity_map');
    await page.getByRole('button', { name: 'Draft opportunity map' }).click();
    const mapDraft = page.getByRole('region', { name: 'Opportunity map draft' });
    await expect(mapDraft.getByLabel('Theme 1 name')).toHaveValue('Invoice', { timeout: 15_000 });
    await mapDraft.getByRole('button', { name: 'Save opportunity map' }).click();
    const map = page.getByRole('article', { name: /^Opportunity map: / });
    await expect(map.getByRole('columnheader', { name: 'Invoice' })).toBeVisible();
    const now = map.getByRole('cell', { name: 'Now, Invoice' });
    await expect(now).toContainText(HMW);
    await expect(now.getByRole('link', { name: `Insight: ${statement}` })).toBeVisible();
    await expect(map.getByRole('cell', { name: 'Later, Invoice' })).toHaveText('');

    // PNG export works for every template.
    await page.getByRole('button', { name: 'Export opportunity map' }).click();
    const [png] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: 'Image (.png)' }).click(),
    ]);
    expect(png.suggestedFilename()).toMatch(/opportunity-map\.png$/);

    // Summary: key findings cite the insight; next steps cite the opportunity.
    await page.goto(`${projectUrl}?tab=artifacts`);
    await page.getByLabel('Template').selectOption('summary');
    await page.getByRole('button', { name: 'Draft summary' }).click();
    await page
      .getByRole('region', { name: 'Summary draft' })
      .getByRole('button', { name: 'Save summary' })
      .click({ timeout: 15_000 });
    const summary = page.getByRole('article', { name: /^Summary: / });
    await expect(summary.getByRole('region', { name: 'Key findings' })).toContainText(statement);
    await expect(summary.getByRole('region', { name: 'Next steps' })).toContainText(HMW);
    await expect(summary.getByRole('region', { name: 'Quotes' })).toContainText(
      'The invoice reminder never arrived',
    );

    // Report by hand: background needs no citation, a finding does.
    await page.goto(`${projectUrl}?tab=artifacts`);
    await page.getByLabel('Template').selectOption('report');
    await page.getByRole('button', { name: 'New report' }).click();
    const report = page.getByRole('region', { name: 'Report draft' });
    await report.getByLabel('Report name').fill('Invoicing report');
    const background = report.getByRole('region', { name: 'Edit Background' });
    await background.getByRole('button', { name: 'Add a line to Background' }).click();
    await background
      .getByRole('textbox', { name: 'Background line 1', exact: true })
      .fill('We wanted to learn how freelancers send invoices.');
    await expect(background.getByRole('note')).toHaveCount(0);
    await expect(background.getByRole('button', { name: /^Cite / })).toHaveCount(0);
    const findings = report.getByRole('region', { name: 'Edit Findings' });
    await findings.getByRole('button', { name: 'Add a line to Findings' }).click();
    await findings
      .getByRole('textbox', { name: 'Findings line 1', exact: true })
      .fill('Reminders go missing.');
    await expect(findings.getByRole('note')).toContainText('Unsupported');
    await report.getByRole('button', { name: 'Save report' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Invoicing report');
    await expect(page.getByText('1 line needs a look')).toBeVisible();

    // The Artifacts page lists all four under the project.
    await page.goto('/artifacts');
    await expect(page.getByRole('region', { name: 'Invoicing' }).getByRole('listitem')).toHaveCount(
      4,
    );
  });
});
