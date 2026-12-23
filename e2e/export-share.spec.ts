import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';
import { addSourceWithObservations } from './support/research';
import { createConfirmedUser } from './support/users';

/**
 * Phase 6d, export and share. A saved persona exports as Markdown (every line
 * with what it cites), a PNG, and a print layout for Save as PDF. A share
 * link is off until made; anyone with it reads the persona without signing
 * in, with nothing linking into the project; turning it off ends it.
 */

const TRANSCRIPT = `Interviewer: How do you handle invoices?
P01: The invoice reminder never arrived and that is so frustrating.
Interviewer: What else?
P01: I always forget to send the invoice, it is a real problem every month.
Interviewer: Anything good?
P01: I usually send the invoice from my phone because I just want it done, and it works well and it is easy.`;

test.describe('Export and share', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('share'));
  });

  test('export a persona as Markdown, PDF and PNG, and share it read-only', async ({
    page,
    browser,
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

    await page.getByRole('tab', { name: /Artifacts/ }).click();
    await page.getByRole('button', { name: 'Draft persona' }).click();
    const draft = page.getByRole('region', { name: 'Persona draft' });
    await draft.getByRole('button', { name: 'Save persona' }).click({ timeout: 15_000 });
    await expect(page).toHaveURL(/\/artifacts\/[0-9a-f-]+$/);
    await expect(page.getByRole('article', { name: 'Persona: The invoice user' })).toBeVisible();

    // Markdown: the persona's words and what they cite.
    await page.getByRole('button', { name: 'Export persona' }).click();
    const [md] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: 'Markdown (.md)' }).click(),
    ]);
    expect(md.suggestedFilename()).toBe('the-invoice-user.md');
    const text = await (await md.createReadStream()).toArray();
    const markdown = Buffer.concat(text).toString('utf8');
    expect(markdown).toContain('# The invoice user');
    expect(markdown).toContain(
      `- Wants “invoice” to go smoothly. _(Insight: ${statement.replace(/\.$/, '')})_`,
    );
    expect(markdown).toMatch(/> “The invoice reminder never arrived[^”]*” — P01\n\n> “/);

    // PNG of the persona.
    await page.getByRole('button', { name: 'Export persona' }).click();
    const [png] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: 'Image (.png)' }).click(),
    ]);
    expect(png.suggestedFilename()).toBe('the-invoice-user.png');

    // PDF: a print layout in a new tab.
    await page.getByRole('button', { name: 'Export persona' }).click();
    const [print] = await Promise.all([
      page.waitForEvent('popup'),
      page.getByRole('menuitem', { name: 'PDF (print)' }).click(),
    ]);
    await print.evaluate(() => (window.print = () => {}));
    await expect(print).toHaveURL(/\/print\/projects\/.+\/artifacts\//);
    await expect(print.getByRole('heading', { level: 1 })).toHaveText('The invoice user');
    await expect(print.getByRole('button', { name: 'Print or save as PDF' })).toBeVisible();
    await print.close();

    // Share: off until a link is made; anyone with it reads the persona without signing in.
    await page.getByRole('button', { name: 'Share persona' }).click();
    const share = page.getByRole('dialog', { name: 'Share this persona' });
    await expect(share).toContainText('Sharing is off');
    await share.getByRole('button', { name: 'Create link' }).click();
    const link = await share
      .getByRole('textbox', { name: 'Share link 1', exact: true })
      .inputValue();
    expect(link).toMatch(/\/s\/[0-9a-f]{64}$/);

    const visitor = await browser.newContext();
    const anon = await visitor.newPage();
    await anon.goto(link);
    const shared = anon.getByRole('article', { name: 'Persona: The invoice user' });
    await expect(shared.getByRole('region', { name: 'Pain points' })).toContainText(
      'Gets frustrated by “invoice”.',
    );
    await expect(shared.getByRole('region', { name: 'Quotes' })).toContainText('P01');
    await expect(shared.getByRole('link')).toHaveCount(0);
    await expect(anon.getByRole('banner').getByText('Shared read-only from Resigna')).toBeVisible();

    // Turned off: the link stops working.
    await share.getByRole('button', { name: 'Turn off share link 1' }).click();
    await expect(share).toContainText('Sharing is off');
    await anon.reload();
    await expect(anon.getByRole('heading', { name: 'This link isn’t available' })).toBeVisible();
    await visitor.close();
  });
});
