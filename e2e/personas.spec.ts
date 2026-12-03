import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';
import { addSourceWithObservations } from './support/research';
import { createConfirmedUser } from './support/users';

/**
 * Phase 6b, personas. Resigna Basic drafts a persona from an accepted
 * insight; nothing is saved until the researcher saves it. Every line cites
 * the insight it comes from. An edit is a new version, an old version can be
 * restored (as a new version), and lines are flagged once what they cite
 * loses its evidence (the participant withdraws consent).
 */

const TRANSCRIPT = `Interviewer: How do you handle invoices?
P01: The invoice reminder never arrived and that is so frustrating.
Interviewer: What else?
P01: I always forget to send the invoice, it is a real problem every month.
Interviewer: Anything good?
P01: I usually send the invoice from my phone because I just want it done, and it works well and it is easy.`;

test.describe('Personas', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('personas'));
  });

  test('draft a persona from insights, edit, restore, and flag it when evidence goes', async ({
    page,
  }) => {
    test.setTimeout(180_000);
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
    await expect(theme.getByText(/AI suggestion|Resigna Basic/)).toBeHidden();
    await page.goto(`${projectUrl}?tab=insights`);
    await page.getByRole('button', { name: 'Draft insights' }).click();
    const insight = page
      .getByRole('list', { name: 'Insights' })
      .getByRole('listitem', { name: /^Insight: / });
    await insight.getByRole('button', { name: 'Accept' }).click({ timeout: 15_000 });
    await expect(insight.getByText(/AI suggestion|Resigna Basic/)).toBeHidden();
    const statement = (await insight.getByRole('paragraph').first().textContent())!.trim();

    // Draft: reviewed in the editor, nothing saved yet.
    await page.getByRole('tab', { name: /Artifacts/ }).click();
    await page.getByRole('button', { name: 'Draft persona' }).click();
    const progress = page.getByRole('region', { name: 'AI progress' });
    await expect(progress).toContainText('nothing is saved until you save it', { timeout: 15_000 });
    const draft = page.getByRole('region', { name: 'Persona draft' });
    await expect(draft.getByLabel('Persona name')).toHaveValue('The invoice user');
    const pains = draft.getByRole('region', { name: 'Edit Pain points' });
    await expect(
      pains.getByRole('textbox', { name: 'Pain points line 1', exact: true }),
    ).toHaveValue('Gets frustrated by “invoice”.');
    await expect(pains.getByRole('link', { name: `Insight: ${statement}` })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Artifacts' })).toHaveCount(0);

    // Save: the persona opens, every line citing its insight; quotes show their words.
    await draft.getByRole('button', { name: 'Save persona' }).click();
    await expect(page).toHaveURL(/\/artifacts\/[0-9a-f-]+$/);
    const persona = page.getByRole('article', { name: 'Persona: The invoice user' });
    const painSection = persona.getByRole('region', { name: 'Pain points' });
    await expect(painSection).toContainText('Gets frustrated by “invoice”.');
    await expect(painSection.getByRole('link', { name: `Insight: ${statement}` })).toHaveAttribute(
      'href',
      /\?tab=insights#insight-/,
    );
    await expect(persona.getByRole('region', { name: 'Goals' })).toContainText(
      'Wants “invoice” to go smoothly.',
    );
    await expect(persona.getByRole('region', { name: 'Quotes' })).toContainText(
      'The invoice reminder never arrived',
    );
    await expect(persona.getByRole('note')).toHaveCount(0);
    await expect(page.getByText('Version 1').first()).toBeVisible();

    // Edit: a new version; a line that cites nothing is flagged as unsupported.
    await page.getByRole('button', { name: 'Edit persona' }).click();
    await page.getByLabel('Persona name').fill('The busy freelancer');
    const needs = page.getByRole('region', { name: 'Edit Needs' });
    await needs.getByRole('button', { name: 'Add a line to Needs' }).click();
    await needs
      .getByRole('textbox', { name: 'Needs line 1', exact: true })
      .fill('Needs reminders that actually arrive.');
    await expect(needs.getByRole('note')).toContainText('Unsupported');
    await needs.getByRole('button', { name: 'Cite insights for Needs line 1' }).click();
    const cite = page.getByRole('dialog', { name: 'Cite insights' });
    await cite.getByLabel(statement).check();
    await cite.getByRole('button', { name: 'Done' }).click();
    await expect(needs.getByRole('note')).toHaveCount(0);
    await page.getByRole('button', { name: 'Save as new version' }).click();
    const renamed = page.getByRole('article', { name: 'Persona: The busy freelancer' });
    await expect(renamed.getByRole('region', { name: 'Needs' })).toContainText(
      'Needs reminders that actually arrive.',
    );
    const versions = page.getByRole('list', { name: 'Versions' });
    await expect(versions.getByRole('listitem')).toHaveCount(2);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The busy freelancer');

    // Restore version 1: a third version; history is kept.
    await versions.getByRole('button', { name: /Version 1/ }).click();
    await expect(page.getByText("You're looking at version 1")).toBeVisible();
    await expect(persona).toBeVisible();
    await page.getByRole('button', { name: 'Restore this version' }).click();
    await expect(versions.getByRole('listitem')).toHaveCount(3);
    await expect(versions.getByRole('listitem').first()).toContainText('Restored version 1');
    await expect(versions.getByRole('listitem').first()).toContainText('Current');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The invoice user');
    await expect(persona.getByRole('region', { name: 'Needs' })).toContainText('Nothing here yet.');

    // The Artifacts page lists it under its project.
    await page.goto('/artifacts');
    await expect(page.getByRole('region', { name: 'Invoicing' })).toContainText('The invoice user');

    // P01 withdraws consent: the insight loses its evidence and the quote is hidden.
    await page.goto(`${projectUrl}?tab=participants`);
    await page.getByRole('button', { name: 'Actions for P01' }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    const edit = page.getByRole('dialog', { name: 'Edit P01' });
    await edit.getByLabel('Consent withdrawn').check();
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(edit).toBeHidden();
    await page.goto(`${projectUrl}?tab=artifacts`);
    await page.getByRole('link', { name: /The invoice user/ }).click();
    await expect(page.getByText('Some lines need a look')).toBeVisible();
    await expect(persona.getByRole('region', { name: 'Pain points' })).toContainText(
      'Unsupported: nothing it cites still holds.',
    );
    await expect(persona.getByRole('region', { name: 'Quotes' })).toContainText(
      'Quote hidden: the participant withdrew consent.',
    );
    await expect(persona.getByRole('region', { name: 'Quotes' })).not.toContainText(
      'The invoice reminder never arrived',
    );
  });
});
