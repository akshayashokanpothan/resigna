import { expect, test, type Page } from '@playwright/test';
import { signIn } from './support/auth';
import { seedStudy } from './support/seed';
import { adminClient, createConfirmedUser } from './support/users';

/**
 * Phase 10a. "Prepare findings" on Resigna Basic, from raw interviews to a draft findings page,
 * with two stops for a person. No background worker here, so the open page drives the run.
 */

const interview = (person: string, lines: string[]) =>
  ['Interviewer: How did paying go?', ...lines.map((l) => `${person}: ${l}`)].join('\n');

const INTERVIEWS = [
  {
    person: 'P01',
    text: interview('P01', [
      'The delivery fee only showed on the last screen and that is so frustrating.',
      'I always struggle to find the delivery fee before I pay, it is a real problem.',
    ]),
  },
  {
    person: 'P02',
    text: interview('P02', [
      'I stopped because the delivery fee was a problem, it was confusing and I hate surprises.',
      'I usually check the delivery fee first because I need to know the total.',
    ]),
  },
  {
    person: 'P03',
    text: interview('P03', [
      'The delivery fee was hidden and it made me annoyed, I could not find it.',
      'I like that the delivery fee is easy to understand once it shows, it works well.',
    ]),
  },
  {
    person: 'P04',
    consent: 'limited' as const,
    text: interview('P04', ['I hate the delivery fee, it is a terrible problem every time.']),
  },
];

async function startRun(page: Page) {
  await page.goto('/agent');
  await page.getByRole('button', { name: 'See the plan' }).click();
  await expect(page.getByRole('list', { name: 'Plan' }).getByRole('listitem')).toHaveCount(8);
  await page.getByRole('button', { name: 'Start run' }).click();
  await expect(page).toHaveURL(/\/agent\/runs\/[0-9a-f-]{36}$/);
}

test.describe('R-Agent runs', () => {
  test('prepares findings and stops twice for a person', async ({ page }) => {
    test.setTimeout(180_000);
    const user = await createConfirmedUser('runs');
    await signIn(page, user);
    const seeded = await seedStudy(page, user.email, {
      project: 'Checkout research',
      study: 'Checkout interviews',
      interviews: INTERVIEWS,
    });
    const admin = adminClient();
    const statusOf = async (table: string) => {
      const { data } = await admin
        .from(table)
        .select('validation_status')
        .eq('project_id', seeded.projectId);
      return (data ?? []).map((r) => r.validation_status as string);
    };

    await page.goto('/agent');
    await page.getByRole('button', { name: 'See the plan' }).click();
    await expect(page.getByText('3 of 4 interviews in this study.')).toBeVisible();
    await expect(
      page.getByText(/Left out: P04, Interview 4, because consent is limited/),
    ).toBeVisible();
    await startRun(page);

    // First stop: nothing is accepted before the person answers.
    await expect(page.getByRole('heading', { name: /^Review \d+ observations?$/ })).toBeVisible({
      timeout: 90_000,
    });
    expect(await statusOf('evidence')).not.toContain('accepted');
    expect(await statusOf('observations')).not.toContain('accepted');
    await expect(page.getByText('P04')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'R-Agent 1 waiting for you' })).toBeVisible();
    await page.getByRole('button', { name: /^Accept \d+ and continue$/ }).click();

    // Second stop.
    await expect(page.getByRole('heading', { name: /^Review \d+ insights?$/ })).toBeVisible({
      timeout: 90_000,
    });
    expect(await statusOf('insights')).not.toContain('accepted');
    await page.getByRole('button', { name: /^Accept \d+ and continue$/ }).click();

    await expect(page.getByRole('heading', { name: /findings page is ready/ })).toBeVisible({
      timeout: 60_000,
    });
    const checks = page.getByRole('region', { name: 'R-Agent checked its own work' });
    await expect(checks.getByRole('listitem')).toHaveCount(4);
    const { data: pages } = await admin
      .from('findings_pages')
      .select('status')
      .eq('project_id', seeded.projectId);
    expect(pages).toEqual([{ status: 'draft' }]);

    await page.getByRole('link', { name: 'Open findings page' }).click();
    await expect(page.getByText(/Every finding links to the quotes behind it/)).toBeVisible();
  });

  test('puts observations accepted earlier into themes', async ({ page }) => {
    test.setTimeout(120_000);
    const user = await createConfirmedUser('runs-placed');
    await signIn(page, user);
    const { projectId } = await seedStudy(page, user.email, {
      project: 'Checkout research',
      study: 'Checkout interviews',
      interviews: INTERVIEWS.slice(0, 3),
    });
    await startRun(page);
    const review = page.getByRole('heading', { name: /^Review \d+ observations?$/ });
    await expect(review).toBeVisible({ timeout: 60_000 });
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await page.getByRole('button', { name: 'Stop run' }).click();
    await expect(page.getByText('Stopped', { exact: true }).first()).toBeVisible();

    // Everything accepted by hand, and no theme for any of it.
    const admin = adminClient();
    await admin.from('themes').delete().eq('project_id', projectId);
    const { data: project } = await admin
      .from('projects')
      .select('created_by')
      .eq('id', projectId)
      .single();
    for (const table of ['evidence', 'evidence_links', 'observations']) {
      const { error } = await admin
        .from(table)
        .update({
          validation_status: 'accepted',
          reviewed_by: project!.created_by,
          reviewed_at: new Date().toISOString(),
        })
        .eq('project_id', projectId);
      expect(error).toBeNull();
    }

    await startRun(page);
    await expect(review).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('Already accepted').first()).toBeVisible();
    await page.getByRole('button', { name: /^Accept \d+ and continue$/ }).click();
    await expect(page.getByText(/^\d+ placed in themes$/)).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Review \d+ insights?$/ })).toBeVisible({
      timeout: 60_000,
    });
    const { data: themes } = await admin
      .from('themes')
      .select('validation_status')
      .eq('project_id', projectId);
    expect(themes!.map((t) => t.validation_status)).toContain('accepted');
  });

  test('keeps a long project name on one line in the picker', async ({ page }) => {
    const user = await createConfirmedUser('runs-names');
    await signIn(page, user);
    await seedStudy(page, user.email, {
      project: 'D2C orders, payments and global shipping across every market we sell in',
      study: 'Founder interviews',
      interviews: [],
    });
    await page.goto('/agent');
    await expect(page.getByRole('button', { name: 'See the plan' })).toBeEnabled();
    // A label that wraps makes its field taller, which used to push "Project" above "Study".
    const top = async (label: string) =>
      (await page.getByText(label, { exact: true }).boundingBox())!.y;
    expect(await top('Project')).toBe(await top('Study'));
  });

  test('pauses at its spending limit and goes on when a person raises it', async ({ page }) => {
    test.setTimeout(120_000);
    const user = await createConfirmedUser('runs');
    await signIn(page, user);
    const { projectId, studyId } = await seedStudy(page, user.email, {
      project: 'Checkout research',
      study: 'Checkout interviews',
      interviews: INTERVIEWS.slice(0, 2),
    });
    const started = await page.request.post('/api/agent/runs', { data: { projectId, studyId } });
    const { runId } = (await started.json()) as { runId: string };
    const { error } = await adminClient().from('ai_runs').insert({
      project_id: projectId,
      agent_run_id: runId,
      task: 'analyze-source',
      task_version: 1,
      provider: 'test',
      model: 'test',
      status: 'succeeded',
      cost_usd: 0.6,
      started_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
    });
    expect(error).toBeNull();

    await page.goto(`/agent/runs/${runId}`);
    await expect(page.getByText('It reached its spending limit')).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Raise the limit to $1.20' }).click();
    await expect(page.getByRole('heading', { name: /^Review \d+ observations?$/ })).toBeVisible({
      timeout: 60_000,
    });

    // Someone outside the workspace sees nothing and can't move it.
    const other = await page
      .context()
      .browser()!
      .newContext({ baseURL: new URL(page.url()).origin });
    const stranger = await other.newPage();
    await signIn(stranger, await createConfirmedUser('stranger'));
    for (const [method, path] of [
      ['post', 'advance'],
      ['get', 'review?step=review_evidence'],
    ] as const) {
      const response = await stranger.request[method](`/api/agent/runs/${runId}/${path}`);
      expect(response.status()).toBe(404);
    }
    await other.close();
  });

  test('leaves out someone who withdraws consent while it waits, and can be stopped', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const user = await createConfirmedUser('runs');
    await signIn(page, user);
    const seeded = await seedStudy(page, user.email, {
      project: 'Checkout research',
      study: 'Checkout interviews',
      interviews: INTERVIEWS,
    });
    await startRun(page);
    await expect(page.getByRole('heading', { name: /^Review \d+ observations?$/ })).toBeVisible({
      timeout: 90_000,
    });
    const quotes = page.getByRole('button', { name: /^\d+ quotes? from/ });
    await quotes.first().click();

    const { error } = await adminClient()
      .from('participants')
      .update({ consent_status: 'withdrawn', consent_recorded_at: new Date().toISOString() })
      .eq('id', seeded.people['P01']!);
    expect(error).toBeNull();
    await page.reload();
    await expect(page.getByRole('heading', { name: /^Review \d+ observations?$/ })).toBeVisible();
    for (const button of await quotes.all()) await button.click();
    await expect(page.getByRole('link', { name: /^P02/ }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /^P01/ })).toHaveCount(0);

    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await page.getByRole('button', { name: 'Stop run' }).click();
    await expect(page.getByText('This run was stopped')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Run again' })).toBeVisible();
  });
});
