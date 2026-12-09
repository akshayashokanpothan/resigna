import { expect, type Page } from '@playwright/test';
import type { TestUser } from './users';

export async function signIn(page: Page, user: TestUser): Promise<void> {
  // New owners are offered the Pro trial in a dialog (it would cover the page); mark it answered.
  await page.addInitScript(() => window.localStorage.setItem('resigna.trial-offer.seen', '1'));
  await page.goto('/login');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/projects$/);
}
