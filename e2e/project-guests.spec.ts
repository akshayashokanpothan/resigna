import { createClient } from '@supabase/supabase-js';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './support/auth';
import { createConfirmedUser, type TestUser } from './support/users';

/**
 * Project guests (migration 0046): share one project with someone outside the workspace, for a
 * set time, and tell people's work apart on shared evidence.
 */
function admin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function userId(email: string): Promise<string> {
  const { data, error } = await admin().auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  return data.users.find((u) => u.email === email)!.id;
}

/** The owner's project, made through the app, plus a second project guests must never see. */
async function ownerWithProjects(page: Page, owner: TestUser) {
  await signIn(page, owner);
  const make = async (name: string) => {
    await page.getByRole('button', { name: 'New project' }).first().click();
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Create project' }).click();
    await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { name })).toBeVisible();
    const id = page.url().split('/projects/')[1]!;
    await page.goto('/projects');
    return id;
  };
  const shared = await make('Onboarding interviews');
  const hidden = await make('Pricing research');
  return { shared, hidden };
}

async function shareWith(
  page: Page,
  projectId: string,
  email: string,
  { role, period }: { role: 'Editor' | 'Viewer'; period: string },
): Promise<string> {
  await page.goto(`/projects/${projectId}`);
  await page.getByRole('button', { name: /People with access/ }).click();
  await page
    .getByRole('dialog', { name: 'People with access' })
    .getByRole('button', { name: 'Share', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: /^Share “/ });
  await dialog.getByLabel('Email').fill(email);
  await dialog.getByRole('radio', { name: new RegExp(`^${role}`) }).click();
  await dialog.getByRole('radio', { name: period }).click();
  await dialog.getByRole('button', { name: 'Send invite' }).click();
  const link = await page
    .getByRole('dialog', { name: 'Invitation ready' })
    .locator('code')
    .innerText();
  expect(link).toMatch(/\/guest-invite\//);
  return new URL(link).pathname;
}

test.describe('project guests', () => {
  test('an editor guest sees only the shared project, then loses it when removed', async ({
    page,
    browser,
  }) => {
    const owner = await createConfirmedUser('owner');
    const guest = await createConfirmedUser('guest');
    const { shared, hidden } = await ownerWithProjects(page, owner);

    const invitePath = await shareWith(page, shared, guest.email, {
      role: 'Editor',
      period: '30 days',
    });
    await page.keyboard.press('Escape');

    // The guest opens the link and accepts.
    const guestPage = await (await browser.newContext()).newPage();
    await signIn(guestPage, guest);
    await guestPage.goto(invitePath);
    await expect(
      guestPage.getByRole('heading', { name: /Open “Onboarding interviews”/ }),
    ).toBeVisible();
    await guestPage.getByRole('button', { name: 'Accept and open' }).click();
    await guestPage.getByRole('button', { name: 'Open the project' }).click();
    await expect(guestPage).toHaveURL(new RegExp(`/projects/${shared}$`));
    await expect(guestPage.getByText(/You have Editor access to this project/)).toBeVisible();
    await expect(guestPage.getByRole('button', { name: 'Edit project' })).toHaveCount(0);

    // Home of projects lists it under "Shared with you"; the other project is out of reach.
    await guestPage.goto('/projects');
    const sharedList = guestPage.getByRole('region', { name: 'Shared with you' });
    await expect(sharedList.getByText('Onboarding interviews')).toBeVisible();
    await expect(sharedList.getByText(/Ends in 30 days/)).toBeVisible();
    await guestPage.goto(`/projects/${hidden}`);
    await expect(guestPage.getByText('Pricing research')).toHaveCount(0);

    // The owner sees the guest with an end time, extends it, then removes it.
    await page.goto(`/projects/${shared}`);
    await page.getByRole('button', { name: /People with access/ }).click();
    const people = page.getByRole('dialog', { name: 'People with access' });
    await expect(people.getByText('Project guests')).toBeVisible();
    await expect(people.getByText(/Ends in 30 days/)).toBeVisible();
    await people.getByRole('button', { name: /Extend/ }).click();
    await page.getByRole('menuitem', { name: 'Add 7 days' }).click();
    await expect(people.getByText(/Ends in 37 days/)).toBeVisible();
    await people.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(people.getByText('No guests yet.')).toBeVisible();

    await guestPage.goto('/projects');
    await expect(guestPage.getByRole('region', { name: 'Shared with you' })).toHaveCount(0);
    await guestPage.goto(`/projects/${shared}`);
    await expect(guestPage.getByText(/You have Editor access/)).toHaveCount(0);
  });

  test('a viewer guest reads but cannot change anything', async ({ page, browser }) => {
    const owner = await createConfirmedUser('owner');
    const guest = await createConfirmedUser('viewer');
    const { shared } = await ownerWithProjects(page, owner);
    const invitePath = await shareWith(page, shared, guest.email, {
      role: 'Viewer',
      period: '7 days',
    });

    const guestPage = await (await browser.newContext()).newPage();
    await signIn(guestPage, guest);
    await guestPage.goto(invitePath);
    await guestPage.getByRole('button', { name: 'Accept and open' }).click();
    await guestPage.getByRole('button', { name: 'Open the project' }).click();
    await expect(guestPage.getByText(/You have Viewer access to this project/)).toBeVisible();
    await expect(guestPage.getByRole('button', { name: 'Add source' })).toHaveCount(0);
    await expect(guestPage.getByRole('button', { name: 'New study' })).toHaveCount(0);
  });

  test('the wrong account cannot accept, and an unknown link is explained', async ({
    page,
    browser,
  }) => {
    const owner = await createConfirmedUser('owner');
    const guest = await createConfirmedUser('guest');
    const stranger = await createConfirmedUser('stranger');
    const { shared } = await ownerWithProjects(page, owner);
    const invitePath = await shareWith(page, shared, guest.email, {
      role: 'Editor',
      period: 'No end',
    });

    const strangerPage = await (await browser.newContext()).newPage();
    await signIn(strangerPage, stranger);
    await strangerPage.goto(invitePath);
    await expect(strangerPage.getByText(/signed in with a different email/)).toBeVisible();
    await expect(strangerPage.getByRole('button', { name: 'Accept and open' })).toBeDisabled();
    await strangerPage.goto('/guest-invite/not-a-real-token');
    await expect(strangerPage.getByText('This invitation link doesn’t work')).toBeVisible();
  });

  test('the free plan counts guests as people', async ({ page }) => {
    const owner = await createConfirmedUser('owner');
    const { shared } = await ownerWithProjects(page, owner);
    for (const n of [1, 2]) {
      await shareWith(page, shared, `guest-${n}-${Date.now()}@example.com`, {
        role: 'Viewer',
        period: '7 days',
      });
      await page.keyboard.press('Escape');
    }
    await page.goto(`/projects/${shared}`);
    await page.getByRole('button', { name: /People with access/ }).click();
    await page
      .getByRole('dialog', { name: 'People with access' })
      .getByRole('button', { name: 'Share', exact: true })
      .click();
    const dialog = page.getByRole('dialog', { name: /^Share “/ });
    await dialog.getByLabel('Email').fill('third@example.com');
    await dialog.getByRole('button', { name: 'Send invite' }).click();
    await expect(dialog.getByText(/free plan holds 3 people/)).toBeVisible();
  });
});

test.describe('whose work is whose', () => {
  test('observations show who made them, and the filter narrows to one person', async ({
    page,
    browser,
  }) => {
    const owner = await createConfirmedUser('owner');
    const guest = await createConfirmedUser('guest');
    const { shared } = await ownerWithProjects(page, owner);
    const invitePath = await shareWith(page, shared, guest.email, {
      role: 'Editor',
      period: '30 days',
    });
    const guestPage = await (await browser.newContext()).newPage();
    await signIn(guestPage, guest);
    await guestPage.goto(invitePath);
    await guestPage.getByRole('button', { name: 'Accept and open' }).click();
    await guestPage.getByRole('button', { name: 'Open the project' }).click();

    const ownerId = await userId(owner.email);
    const guestId = await userId(guest.email);
    const { error } = await admin()
      .from('observations')
      .insert([
        {
          project_id: shared,
          kind: 'pain_point',
          content: 'New hires wait for laptops',
          created_by: ownerId,
        },
        {
          project_id: shared,
          kind: 'pain_point',
          content: 'The welcome email arrived late',
          created_by: guestId,
        },
      ]);
    expect(error).toBeNull();

    await page.goto(`/projects/${shared}?tab=observations`);
    const list = page.getByRole('list', { name: 'Observations' });
    await expect(list.getByText('New hires wait for laptops')).toBeVisible();
    await expect(list.getByText('The welcome email arrived late')).toBeVisible();
    const filters = page.getByRole('group', { name: 'Show work by' });
    await expect(filters.getByRole('button', { name: /Everyone/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(list.getByText('You', { exact: true })).toBeVisible();

    await filters.getByRole('button', { name: /Just me/ }).click();
    await expect(list.getByText('New hires wait for laptops')).toBeVisible();
    await expect(list.getByText('The welcome email arrived late')).toHaveCount(0);

    await filters.getByRole('button', { name: /Test Researcher/ }).click();
    await expect(list.getByText('The welcome email arrived late')).toBeVisible();
    await expect(list.getByText('New hires wait for laptops')).toHaveCount(0);

    await filters.getByRole('button', { name: /Everyone/ }).click();
    await expect(list.getByText('New hires wait for laptops')).toBeVisible();
  });
});
