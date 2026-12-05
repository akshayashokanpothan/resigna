import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';
import { createConfirmedUser } from './support/users';

/**
 * Phase 4b, insights. From an accepted theme, Resigna Basic drafts an insight
 * with "N of M", a confidence level and why, the quotes behind it and a quote
 * that pushes back. A person edits it and accepts it.
 */

const TRANSCRIPT = `Interviewer: How do you handle invoices?
P01: The invoice reminder never arrived and that is so frustrating.
Interviewer: What else?
P01: I always forget to send the invoice, it is a real problem every month.
Interviewer: Anything good?
P01: I usually send the invoice from my phone because I just want it done, and it works well and it is easy.`;

test.describe('Insights', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('insights'));
  });

  test('draft, review and accept an insight with push-back', async ({ page }) => {
    test.setTimeout(120_000);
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

    await page.getByRole('button', { name: 'Add source' }).click();
    const add = page.getByRole('dialog', { name: 'Add source' });
    await add.getByLabel('Transcript or notes').fill(TRANSCRIPT);
    await add.getByLabel('Title').fill('Interview 1');
    await add.getByRole('button', { name: 'Add source' }).click();
    await page.getByRole('link', { name: /Interview 1/ }).click();
    await expect(page.getByTestId('source-reader')).toContainText('invoice reminder', {
      timeout: 30_000,
    });

    const bar = page.getByRole('region', { name: 'AI suggestions for this source' });
    const panel = page.getByTestId('ai-suggestions');
    await bar.getByRole('button', { name: 'Find evidence' }).click();
    const evidence = panel.getByRole('region', { name: 'Suggested evidence' });
    await evidence.getByRole('button', { name: /^Accept \d+/ }).click({ timeout: 15_000 });
    await expect(evidence).toBeHidden();
    await bar.getByRole('button', { name: 'Suggest observations' }).click();
    const observations = panel.getByRole('region', { name: 'Suggested observations' });
    await expect(observations.getByRole('button', { name: 'Accept' })).toHaveCount(2, {
      timeout: 15_000,
    });
    await observations.getByRole('button', { name: 'Accept' }).first().click();
    await expect(observations.getByRole('button', { name: 'Accept' })).toHaveCount(1);
    await observations.getByRole('button', { name: 'Accept' }).first().click();
    await expect(observations).toBeHidden();

    const projectUrl = page.url().replace(/\/sources\/.*/, '');
    await page.goto(`${projectUrl}?tab=themes`);
    await page.getByRole('button', { name: 'Suggest themes' }).click();
    const theme = page.getByRole('region', { name: 'Theme: Invoice' });
    await theme.getByRole('button', { name: 'Accept' }).click({ timeout: 15_000 });
    await expect(theme.getByText(/AI suggestion|Resigna Basic/)).toBeHidden();

    // Draft insights: the steps show, then the draft with its confidence and why.
    await page.goto(`${projectUrl}?tab=insights`);
    await page.getByRole('button', { name: 'Draft insights' }).click();
    const progress = page.getByRole('region', { name: 'AI progress' });
    await expect(progress).toContainText('Drafting a finding for each theme with Resigna Basic');
    await expect(progress).toContainText('waiting below', { timeout: 15_000 });

    const list = page.getByRole('list', { name: 'Insights' });
    const card = list.getByRole('listitem', { name: /^Insight: / });
    await expect(card).toContainText('The participant runs into trouble with “invoice”.');
    await expect(card).toContainText(/AI suggestion|Resigna Basic/);
    await expect(card).toContainText('Low confidence');
    await expect(card).toContainText(
      'Why low: 1 of 1 participant, 2 supporting quotes, 1 quote pushes back (P01).',
    );
    await expect(card).toContainText('Theme: Invoice');
    // The push-back quote is shown open; supporting quotes open on click.
    await expect(card.getByRole('list', { name: '1 quote pushes back' })).toContainText(
      'it works well and it is easy',
    );
    await card.getByRole('button', { name: /Supported by 2 quotes/ }).click();
    await expect(
      card.getByRole('list', { name: /Supported by 2 quotes/ }).getByRole('link'),
    ).toHaveCount(2);

    // Edit before accepting.
    await card.getByRole('button', { name: 'Edit' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit insight' });
    await dialog.getByLabel('Insight').fill('Freelancers forget to send invoices on time');
    await dialog.getByRole('button', { name: 'Save and accept' }).click();
    await expect(dialog).toBeHidden();
    await expect(card).toContainText('Freelancers forget to send invoices on time');
    await expect(card.getByText(/AI suggestion|Resigna Basic/)).toBeHidden();
    await expect(page.getByRole('tab', { name: /Insights/ })).toContainText('1');

    // Nothing left to draft: every accepted theme has an insight.
    await page.reload();
    await expect(list).toContainText('Freelancers forget to send invoices on time');

    // Knowledge search (5d): the insight, its theme and the quotes are found from Research.
    await page.goto('/research?q=invoice');
    const insights = page.getByRole('region', { name: /^Insights/ });
    await expect(insights.getByRole('link')).toContainText(
      'Freelancers forget to send invoices on time',
    );
    await expect(insights.getByRole('link').first()).toHaveAttribute(
      'href',
      /\?tab=insights#insight-/,
    );
    const themes = page.getByRole('region', { name: /^Themes/ });
    await expect(themes.getByRole('link', { name: /Invoice/ })).toHaveAttribute(
      'href',
      /\?tab=themes#theme-/,
    );
    const quotes = page.getByRole('region', { name: /^Quotes/ });
    await expect(quotes.getByRole('link').first()).toHaveAttribute(
      'href',
      /\/sources\/.+\?evidence=/,
    );
    await expect(quotes).toContainText('P01');

    // Results view: a click shows the quote in its transcript in the preview pane.
    await quotes.getByRole('link').first().click();
    await expect(page).toHaveURL(/\/research\?q=invoice/);
    const preview = page.getByRole('complementary', { name: 'Preview' });
    await expect(preview.getByText(/^In context/)).toBeVisible();
    await expect(preview.getByRole('link', { name: 'Open in source' })).toHaveAttribute(
      'href',
      /\/sources\/.+\?evidence=/,
    );
    await expect(preview.getByRole('heading', { name: 'Used in' })).toBeVisible();

    // Filters narrow the results to one type.
    const filters = page.getByRole('complementary', { name: 'Filters' });
    await filters.getByRole('checkbox', { name: /Insights/ }).check();
    await expect(page.getByRole('region', { name: /^Quotes/ })).toBeHidden();
    await expect(insights).toBeVisible();

    // Start screen: with nothing typed, the latest insights are there, with See all.
    await page.getByRole('button', { name: 'Clear search' }).click();
    const latest = page.getByRole('region', { name: 'Latest insights' });
    await expect(latest).toContainText('Freelancers forget to send invoices on time');
    await expect(page.getByRole('region', { name: 'Recent quotes' })).toContainText('P01');
    await expect(page.getByRole('group', { name: 'Recent searches' })).toContainText('invoice');
    await latest.getByRole('link', { name: /See all/ }).click();
    await expect(page).toHaveURL(/\/research\?type=insight/);
    await expect(page.getByRole('heading', { name: /All insights/ })).toBeVisible();
  });
});
