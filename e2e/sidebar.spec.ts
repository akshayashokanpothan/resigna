import { expect, test, type Page } from '@playwright/test';
import { signIn } from './support/auth';
import { createConfirmedUser } from './support/users';

/**
 * The sidebar keeps its collapsed or expanded state across a reload, and its
 * width always matches what it shows (no wide bar with icons only).
 */

async function sidebarWidth(page: Page): Promise<number> {
  const box = await page.getByRole('complementary', { name: 'Application sidebar' }).boundingBox();
  return Math.round(box?.width ?? 0);
}

test.describe('Sidebar', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test.beforeEach(async ({ page }) => {
    await signIn(page, await createConfirmedUser('sidebar'));
  });

  test('keeps collapsed and expanded state after a reload', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error' && /hydrat/i.test(m.text())) errors.push(m.text());
    });

    await expect.poll(() => sidebarWidth(page)).toBe(228);
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect.poll(() => sidebarWidth(page)).toBe(52);

    await page.reload();
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
    await expect.poll(() => sidebarWidth(page)).toBe(52);

    await page.getByRole('button', { name: 'Expand sidebar' }).click();
    await expect.poll(() => sidebarWidth(page)).toBe(228);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Collapse sidebar' })).toBeVisible();
    await expect.poll(() => sidebarWidth(page)).toBe(228);
    const sidebar = page.getByRole('complementary', { name: 'Application sidebar' });
    await expect(sidebar.getByRole('link', { name: 'Projects', exact: true })).toHaveText(
      /Projects/,
    );

    expect(errors).toEqual([]);
  });

  test('opens a collapsed sidebar on hover and toggles with Ctrl+B', async ({ page }) => {
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect.poll(() => sidebarWidth(page)).toBe(52);
    const sidebar = page.getByRole('complementary', { name: 'Application sidebar' });

    // Hovering shows the labels over the page; the layout width stays 52.
    await sidebar.hover();
    await expect(sidebar.getByRole('link', { name: 'Projects', exact: true })).toHaveText(
      /Projects/,
    );
    expect(await sidebarWidth(page)).toBe(52);

    // Leaving closes it again.
    await page.mouse.move(700, 400);
    await expect(sidebar.getByRole('link', { name: 'Projects', exact: true })).not.toHaveText(
      /Projects/,
    );

    await page.keyboard.press('Control+b');
    await expect.poll(() => sidebarWidth(page)).toBe(228);
    await page.keyboard.press('Control+b');
    await expect.poll(() => sidebarWidth(page)).toBe(52);
  });
});
