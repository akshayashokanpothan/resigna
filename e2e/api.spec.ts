import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { signIn } from './support/auth';
import { createConfirmedUser } from './support/users';

/**
 * Phase 7a, the API and plugin sign-in. A person makes a personal access
 * token in Settings → Integrations and uses it against /api/v1; the FigJam
 * plugin's device-code sign-in is approved in the browser; writes need a
 * write token; revoking a token or disconnecting a plugin stops it.
 */

async function createProjectWithStudy(page: Page, name: string) {
  await page.goto('/projects');
  await page.getByRole('button', { name: 'New project' }).first().click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.getByRole('tab', { name: /Studies/ }).click();
  await page.getByRole('button', { name: 'New study' }).click();
  const study = page.getByRole('dialog', { name: 'New study' });
  await study.getByLabel('Title').fill(`${name} interviews`);
  await study.getByRole('button', { name: 'Create study' }).click();
  await expect(study).toBeHidden();
}

async function createToken(page: Page, name: string, access: 'Read only' | 'Read and write') {
  await page.goto('/settings?tab=integrations');
  await page.getByRole('button', { name: 'New token' }).click();
  const dialog = page.getByRole('dialog', { name: 'New personal access token' });
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByLabel('Access').selectOption({ label: access });
  await dialog.getByRole('button', { name: 'Create token' }).click();
  const shown = page.getByRole('dialog', { name: 'Copy your new token' });
  const token = await shown.getByLabel('New token').inputValue();
  expect(token).toMatch(/^rsg_[0-9a-f]{64}$/);
  await shown.getByRole('button', { name: 'Done' }).click();
  return token;
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function getJson(request: APIRequestContext, url: string, token: string) {
  const res = await request.get(url, { headers: auth(token) });
  expect(res.status(), url).toBe(200);
  return res.json();
}

test.describe('API and plugin sign-in', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('api'));
  });

  test('a personal token reads and writes through /api/v1, then stops when revoked', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    await createProjectWithStudy(page, 'Checkout');

    // Without a token, nothing.
    expect((await request.get('/api/v1/projects')).status()).toBe(401);

    const reader = await createToken(page, 'Read script', 'Read only');
    const writer = await createToken(page, 'Sync script', 'Read and write');
    await expect(page.getByText('Read script')).toBeVisible();
    await expect(page.getByText('Sync script')).toBeVisible();

    const me = await getJson(request, '/api/v1/me', reader);
    expect(me.scopes).toEqual(['read']);
    const { projects } = await getJson(request, '/api/v1/projects', reader);
    expect(projects).toHaveLength(1);
    const projectId: string = projects[0].id;
    const base = `/api/v1/projects/${projectId}`;
    const { studies } = await getJson(request, `${base}/studies`, reader);
    expect(studies[0].title).toBe('Checkout interviews');
    const { cursor: start } = await getJson(request, `${base}/changes`, reader);

    // A read-only token can't write.
    const refused = await request.post(`${base}/themes`, {
      headers: auth(reader),
      data: { name: 'Nope' },
    });
    expect(refused.status()).toBe(403);

    // The plugin's writes: two draft themes, a draft observation, a move, a rename.
    const a = await request.post(`${base}/themes`, {
      headers: auth(writer),
      data: { name: 'Trust', studyId: studies[0].id },
    });
    expect(a.status()).toBe(201);
    const themeA: string = (await a.json()).theme.id;
    const themeB: string = (
      await (
        await request.post(`${base}/themes`, { headers: auth(writer), data: { name: 'Speed' } })
      ).json()
    ).theme.id;
    const obs = await request.post(`${base}/observations`, {
      headers: auth(writer),
      data: { content: 'People abandon checkout when shipping is a surprise', themeId: themeA },
    });
    expect(obs.status()).toBe(201);
    const observationId: string = (await obs.json()).observation.id;
    expect((await obs.json()).observation.status).toBe('draft');

    const move = await request.post(`${base}/observations/${observationId}/move`, {
      headers: auth(writer),
      data: { toThemeId: themeB, fromThemeId: themeA },
    });
    expect(await move.json()).toEqual({ changed: true });
    const rename = await request.patch(`${base}/themes/${themeA}`, {
      headers: auth(writer),
      data: { name: 'Trust and surprises' },
    });
    expect((await rename.json()).theme.name).toBe('Trust and surprises');

    const { themes } = await getJson(request, `${base}/themes`, reader);
    const byName = Object.fromEntries(
      themes.map((t: { name: string; observations: { observationId: string }[] }) => [
        t.name,
        t.observations.map((o) => o.observationId),
      ]),
    );
    expect(byName).toEqual({ 'Trust and surprises': [], Speed: [observationId] });

    const feed = await getJson(request, `${base}/changes?since=${start}`, reader);
    expect(feed.changes.map((c: { entity: string; op: string }) => `${c.entity}:${c.op}`)).toEqual([
      'theme:insert',
      'theme:insert',
      'observation:insert',
      'theme_observation:insert',
      'theme_observation:delete',
      'theme_observation:insert',
      'theme:update',
    ]);

    // Someone else's project, or a made-up one, is not found.
    expect(
      (
        await request.get('/api/v1/projects/00000000-0000-4000-8000-000000000000/themes', {
          headers: auth(reader),
        })
      ).status(),
    ).toBe(404);

    // Revoke in Settings: the token stops working at once.
    await page.goto('/settings?tab=integrations');
    await page.getByRole('button', { name: 'Revoke Read script' }).click();
    await page.getByRole('button', { name: 'Revoke token' }).click();
    await expect(page.getByText('Read script', { exact: true })).toBeHidden();
    expect((await request.get('/api/v1/me', { headers: auth(reader) })).status()).toBe(401);
  });

  test('the FigJam plugin signs in with a code approved in the browser', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000);
    const start = await request.post('/api/v1/auth/device', {
      data: { clientName: 'FigJam plugin' },
    });
    expect(start.status()).toBe(200);
    const device = await start.json();
    expect(device.userCode).toMatch(/^[A-Z]{4}-[A-Z]{4}$/);
    expect(device.interval).toBe(3);

    const poll = () =>
      request.post('/api/v1/auth/token', { data: { deviceCode: device.deviceCode } });
    const pending = await poll();
    expect(pending.status()).toBe(400);
    expect((await pending.json()).error).toBe('authorization_pending');

    // The person types the code (any case), checks it, and approves.
    await page.goto('/connect');
    await page.getByLabel('Code').fill(device.userCode.toLowerCase().replace('-', ' '));
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(
      page.getByRole('heading', { name: 'Connect FigJam plugin to Resigna?' }),
    ).toBeVisible();
    await expect(page.getByLabel('Sign-in code')).toHaveText(device.userCode);
    await page.getByRole('button', { name: 'Approve' }).click();
    await expect(page.getByRole('heading', { name: 'FigJam plugin is connected' })).toBeVisible();

    await page.waitForTimeout(2_100); // the plugin waits between polls
    const done = await poll();
    expect(done.status()).toBe(200);
    const { accessToken, scopes } = await done.json();
    expect(scopes).toEqual(['read', 'write']);
    expect((await getJson(request, '/api/v1/me', accessToken)).scopes).toEqual(['read', 'write']);
    expect((await poll()).status()).toBe(400); // a code works once

    // It shows on the FigJam card; disconnecting signs it out.
    await page.goto('/settings?tab=integrations');
    await page.getByRole('button', { name: 'Manage: FigJam' }).click();
    await page.getByRole('button', { name: 'Disconnect FigJam plugin' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Disconnect', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Get the plugin: FigJam' })).toBeVisible();
    expect((await request.get('/api/v1/me', { headers: auth(accessToken) })).status()).toBe(401);
  });

  test('the FigJam plugin links a board and saves which sticky is which', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    await createProjectWithStudy(page, 'Onboarding');
    const reader = await createToken(page, 'Board reader', 'Read only');
    const writer = await createToken(page, 'Board plugin', 'Read and write');
    const { projects } = await getJson(request, '/api/v1/projects', reader);
    const base = `/api/v1/projects/${projects[0].id}`;

    // A new project's board is empty; drafts from outside tools are not placed.
    const theme: string = (
      await (
        await request.post(`${base}/themes`, { headers: auth(writer), data: { name: 'Draft' } })
      ).json()
    ).theme.id;
    const { board } = await getJson(request, `${base}/board`, reader);
    expect(board).toMatchObject({ themes: [], observations: [], quotes: [] });
    expect(typeof board.cursor).toBe('number');

    // Linking needs write; linking the same file again gives the same board.
    const link = (token: string, name: string) =>
      request.post(`${base}/canvases`, {
        headers: auth(token),
        data: { fileKey: 'figjam-file-1', name },
      });
    expect((await link(reader, 'Board')).status()).toBe(403);
    const first = await link(writer, 'Board');
    expect(first.status()).toBe(200);
    const canvasId: string = (await first.json()).canvas.id;
    expect((await (await link(writer, 'Board renamed')).json()).canvas.id).toBe(canvasId);

    // Saving the layout: invalid cards are skipped; what the board no longer has is dropped.
    const nodes = `${base}/canvases/${canvasId}/nodes`;
    // The plugin runs in a browser frame, so its PUT needs CORS to allow it.
    const preflight = await request.fetch(nodes, { method: 'OPTIONS' });
    expect(preflight.headers()['access-control-allow-methods']).toContain('PUT');
    const save = async (list: unknown[]) => {
      const res = await request.put(nodes, { headers: auth(writer), data: { nodes: list } });
      expect(res.status()).toBe(200);
      return (await res.json()).cards;
    };
    const section = { externalNodeId: '1:2', type: 'theme', itemId: theme, x: 0, y: 0 };
    expect(await save([section, { externalNodeId: '1:3', type: 'note', itemId: theme }])).toBe(1);
    expect(await save([{ ...section, x: 40 }])).toBe(1);
    expect(await save([])).toBe(0);
    expect(
      (
        await request.put(`${base}/canvases/00000000-0000-4000-8000-000000000000/nodes`, {
          headers: auth(writer),
          data: { nodes: [] },
        })
      ).status(),
    ).toBe(404);
  });

  test('changes made on a FigJam board come back as suggestions to review', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    await createProjectWithStudy(page, 'Two-way');
    const reader = await createToken(page, 'Two-way reader', 'Read only');
    const writer = await createToken(page, 'Two-way plugin', 'Read and write');
    const { projects } = await getJson(request, '/api/v1/projects', reader);
    const projectId: string = projects[0].id;
    const base = `/api/v1/projects/${projectId}`;
    const canvasId: string = (
      await (
        await request.post(`${base}/canvases`, {
          headers: auth(writer),
          data: { fileKey: 'figjam-two-way', name: 'Board' },
        })
      ).json()
    ).canvas.id;
    const apply = `${base}/canvases/${canvasId}/apply`;

    // Read-only tokens can't change a board; an unknown op is refused as a whole.
    const ops = [
      { op: 'create_theme', nodeId: '5:1', name: 'Waiting times' },
      {
        op: 'create_observation',
        nodeId: '5:2',
        content: 'Queues at the desk',
        themeNodeId: '5:1',
      },
      { op: 'rename_theme', nodeId: '5:9', themeId: 'not-a-theme', name: 'X' },
    ];
    expect((await request.post(apply, { headers: auth(reader), data: { ops } })).status()).toBe(
      403,
    );
    expect(
      (
        await request.post(apply, { headers: auth(writer), data: { ops: [{ op: 'delete' }] } })
      ).status(),
    ).toBe(400);

    const res = await request.post(apply, { headers: auth(writer), data: { ops } });
    expect(res.status()).toBe(200);
    const { results } = await res.json();
    expect(results.map((r: { applied: boolean }) => r.applied)).toEqual([true, true, false]);
    const themeId: string = results[0].id;
    const observationId: string = results[1].id;

    // They stay on the board as suggestions until someone reviews them.
    const { board } = await getJson(request, `${base}/board`, reader);
    expect(board.themes).toEqual([
      expect.objectContaining({ id: themeId, name: 'Waiting times', status: 'suggested' }),
    ]);
    expect(board.observations).toEqual([
      expect.objectContaining({ id: observationId, status: 'suggested', themeIds: [themeId] }),
    ]);

    // In Resigna: the theme waits as a column, the sticky in "From a board".
    await page.goto(`/projects/${projectId}?tab=themes`);
    const panel = page.getByTestId('board-suggestions');
    await expect(panel).toContainText('Queues at the desk');
    await expect(page.getByRole('region', { name: 'Theme: Waiting times' })).toContainText(
      'From a board',
    );
    await page
      .getByRole('region', { name: 'Theme: Waiting times' })
      .getByRole('button', { name: 'Accept' })
      .click();
    await panel.getByRole('button', { name: 'Accept' }).click();
    await expect(panel).toBeHidden();
    await expect(page.getByRole('region', { name: 'Theme: Waiting times' })).toContainText(
      'Queues at the desk',
    );
  });
});
