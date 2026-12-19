import { expect, type Page } from '@playwright/test';

/** The real server started by playwright.config.ts. */
const REAL_SERVER = 'http://localhost:5175/staff';

export const EMAILS = {
  admin: 'e2e.admin@example.com',
  reception: 'demo.reception@example.com',
  doctor: 'demo.doctor1@example.com',
} as const;

/** Signs in with the development token and collects console errors, page errors and failed responses. */
export async function openAs(page: Page, role: keyof typeof EMAILS): Promise<string[]> {
  return openWithEmail(page, EMAILS[role]);
}

/**
 * Same as openAs, for any fake e-mail (for example someone invited during the test).
 * Admin and reception are asked their work hours on first sign-in; the default answer is saved
 * unless the test wants to see that dialog itself.
 */
export async function openWithEmail(
  page: Page,
  email: string,
  options: { keepWorkHoursDialog?: boolean } = {},
): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.addInitScript((value) => localStorage.setItem('dev-auth-email', value), email);
  await page.goto(REAL_SERVER);
  await expect(page.getByRole('navigation', { name: 'Үндсэн цэс' })).toBeVisible();
  // The dialog renders together with the menu, so it is either there now or not at all.
  const ask = workHoursDialog(page);
  if (!options.keepWorkHoursDialog && (await ask.isVisible())) {
    await ask.getByRole('button', { name: 'Хадгалах' }).click();
    await expect(ask).toBeHidden();
  }
  return errors;
}

export const workHoursDialog = (page: Page) => page.getByRole('dialog', { name: 'Ажлын цагаа оруулна уу' });

export const rail = (page: Page) => page.getByRole('navigation', { name: 'Үндсэн цэс' });

/** Opens a side-rail section and every top tab in it. */
export async function visitAllTabs(page: Page, section: string): Promise<void> {
  await rail(page).getByRole('button', { name: section }).click();
  await expect(rail(page).getByRole('button', { name: section })).toHaveAttribute('aria-current', 'page');
  const tabs = page.getByRole('tablist', { name: `${section} хэсгүүд` }).getByRole('tab');
  const count = await tabs.count();
  for (let i = 0; i < count; i += 1) {
    await tabs.nth(i).click();
    await expect(tabs.nth(i)).toHaveAttribute('aria-selected', 'true');
  }
}

export async function toast(page: Page, text: string | RegExp): Promise<void> {
  await expect(page.getByTestId('toast').filter({ hasText: text }).first()).toBeVisible();
}

/** A 1×1 PNG for uploads. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
