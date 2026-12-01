import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';
import { addSourceWithObservations } from './support/research';
import { createConfirmedUser } from './support/users';

/**
 * Phase 6a, opportunities and decisions. Resigna Basic frames a "How might
 * we" from an accepted insight; a person accepts and prioritises it, records
 * a decision that rests on the insight, and sees the decision flagged once
 * the insight loses its evidence (the participant withdraws consent).
 */

const TRANSCRIPT = `Interviewer: How do you handle invoices?
P01: The invoice reminder never arrived and that is so frustrating.
Interviewer: What else?
P01: I always forget to send the invoice, it is a real problem every month.
Interviewer: Anything good?
P01: I usually send the invoice from my phone because I just want it done, and it works well and it is easy.`;

test.describe('Opportunities and decisions', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('decisions'));
  });

  test('suggest an opportunity, record a decision on an insight, flag it when evidence goes', async ({
    page,
  }) => {
    test.setTimeout(150_000);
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

    // A theme, then an accepted insight.
    const projectUrl = page.url().replace(/\/sources\/.*/, '');
    await page.goto(`${projectUrl}?tab=themes`);
    await page.getByRole('button', { name: 'Suggest themes' }).click();
    const theme = page.getByRole('region', { name: 'Theme: Invoice' });
    await theme.getByRole('button', { name: 'Accept' }).click({ timeout: 15_000 });
    await expect(theme.getByText('AI suggestion')).toBeHidden();
    await page.goto(`${projectUrl}?tab=insights`);
    await page.getByRole('button', { name: 'Draft insights' }).click();
    const insight = page
      .getByRole('list', { name: 'Insights' })
      .getByRole('listitem', { name: /^Insight: / });
    await insight.getByRole('button', { name: 'Accept' }).click({ timeout: 15_000 });
    await expect(insight.getByText('AI suggestion')).toBeHidden();
    const statement = (await insight.getByRole('paragraph').first().textContent())!.trim();

    // Opportunities: a "How might we" from the insight, accepted and prioritised.
    await page.getByRole('tab', { name: /Opportunities/ }).click();
    await page.getByRole('button', { name: 'Suggest opportunities' }).click();
    const progress = page.getByRole('region', { name: 'AI progress' });
    await expect(progress).toContainText('waiting below', { timeout: 15_000 });
    const hmw = page
      .getByRole('list', { name: 'Opportunities' })
      .getByRole('listitem', { name: /^Opportunity: How might we/ });
    await expect(hmw).toContainText('AI suggestion');
    await expect(hmw).toContainText('How might we make “invoice” less of a struggle for people?');
    await hmw.getByRole('button', { name: 'Show details' }).click();
    await expect(hmw.getByRole('list', { name: 'From 1 insight' })).toContainText(statement);
    await hmw.getByRole('button', { name: 'Accept' }).click();
    await expect(hmw.getByText('AI suggestion')).toBeHidden();
    await hmw.getByLabel('Priority').selectOption('now');
    await expect(page.getByRole('tab', { name: /Opportunities/ })).toContainText('1');
    // Nothing new to suggest: the insight already has an opportunity.
    await page.getByRole('button', { name: 'Suggest opportunities' }).click();
    await expect(progress).toContainText('already has an opportunity', { timeout: 15_000 });

    // Decisions: record one that rests on the insight and answers the opportunity.
    await page.getByRole('tab', { name: /Decisions/ }).click();
    await page.getByRole('button', { name: 'Record decision' }).click();
    const dialog = page.getByRole('dialog', { name: 'Record a decision' });
    await dialog.getByLabel('Decision').fill('Send invoice reminders by text message');
    await dialog.getByLabel('Why').fill('Email reminders go missing.');
    await dialog.getByLabel('Status').selectOption('accepted');
    await dialog.getByLabel(statement).check();
    await dialog.getByLabel('How might we make “invoice” less of a struggle for people?').check();
    await dialog.getByRole('button', { name: 'Record decision' }).click();
    await expect(dialog).toBeHidden();
    const decision = page.getByRole('listitem', {
      name: 'Decision: Send invoice reminders by text message',
    });
    await expect(decision).toContainText('Accepted');
    await expect(decision.getByRole('list', { name: 'Rests on 1 insight' })).toContainText(
      statement,
    );
    await expect(decision.getByRole('link', { name: /less of a struggle/ })).toHaveAttribute(
      'href',
      /\?tab=opportunities#opportunity-/,
    );
    await expect(decision.getByRole('note')).toHaveCount(0);

    // The insight shows the decision that rests on it.
    await page.getByRole('tab', { name: /Insights/ }).click();
    await expect(insight).toContainText('Decision resting on it:');
    await expect(
      insight.getByRole('link', { name: 'Send invoice reminders by text message' }),
    ).toHaveAttribute('href', /\?tab=decisions#decision-/);

    // P01 withdraws consent: the insight has no evidence left, so the decision is flagged.
    await page.getByRole('tab', { name: /Participants/ }).click();
    await page.getByRole('button', { name: 'Actions for P01' }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    const edit = page.getByRole('dialog', { name: 'Edit P01' });
    await edit.getByLabel('Consent withdrawn').check();
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(edit).toBeHidden();
    await page.goto(`${projectUrl}?tab=decisions`);
    await expect(decision.getByRole('note')).toContainText('has lost its footing');
    await expect(decision).toContainText('No evidence left');

    // A later decision supersedes it; both stay in the log.
    await page.getByRole('button', { name: 'Record decision' }).click();
    await dialog.getByLabel('Decision').fill('Show invoice status in the app');
    await dialog.getByRole('button', { name: 'Record decision' }).click();
    await expect(dialog).toBeHidden();
    await decision.getByRole('button', { name: 'Actions for decision' }).click();
    await page.getByRole('menuitem', { name: 'Superseded by…' }).click();
    const supersede = page.getByRole('dialog', { name: 'Mark as superseded' });
    await supersede.getByRole('button', { name: 'Mark as superseded' }).click();
    await expect(decision).toContainText('Superseded');
    await expect(decision).toContainText('Superseded by Show invoice status in the app');
    await expect(page.getByRole('tab', { name: /Decisions/ })).toContainText('2');
  });
});
