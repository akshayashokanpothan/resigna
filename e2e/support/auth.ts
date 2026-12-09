import { expect, type Page } from '@playwright/test';
import type { TestUser } from './users';

/** Closes the first-visit welcome dialog on Home when it is showing (new, empty workspaces). */
export async function dismissWelcome(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
  const welcome = page.getByRole('dialog', { name: /Welcome to Resigna/ });
  if (await welcome.isVisible()) {
    await welcome.getByRole('button', { name: 'Skip' }).click();
    await expect(welcome).toBeHidden();
  }
}

export async function signIn(page: Page, user: TestUser): Promise<void> {
  // New owners are offered the Pro trial in a dialog (it would cover the page); mark it answered.
  await page.addInitScript(() => window.localStorage.setItem('resigna.trial-offer.seen', '1'));
  await page.goto('/login');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/overview$/);
  await dismissWelcome(page);
  // Most specs work from the Projects list; sign-in itself lands on Home.
  await page.goto('/projects');
}
