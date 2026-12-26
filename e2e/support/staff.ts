import { expect, test, type Page, type Request } from '@playwright/test';

/**
 * Pages a test opens with browser.newContext() stay open until the worker ends. On /staff and
 * /doctor each one listens for live updates and loads its lists again after every change, so
 * leftover pages from earlier tests slow the server down. Close them after each test.
 */
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((c) => c.close().catch(() => undefined)));
});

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
  trackRequests(page);
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.addInitScript((value) => localStorage.setItem('dev-auth-email', value), email);
  await page.goto(REAL_SERVER);
  await expect(page.getByRole('navigation', { name: 'Үндсэн цэс' })).toBeVisible();
  // The dialog renders together with the menu, so it is either there now or not at all.
  const ask = workHoursDialog(page);
  if (!options.keepWorkHoursDialog && (await ask.isVisible())) {
    await ask.getByRole('button', { name: 'Хадгалаад эхлэх' }).click();
    await expect(ask).toBeHidden();
  }
  return errors;
}

export const workHoursDialog = (page: Page) => page.getByRole('dialog', { name: /^Тавтай морил, / });

export const rail = (page: Page) => page.getByRole('navigation', { name: 'Үндсэн цэс' });

/** Opens a side-rail section and every top tab in it. */
/** Matches an element whose whole text is exactly this. */
export function exactText(text: string): RegExp {
  return new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
}

export async function visitAllTabs(page: Page, section: string): Promise<void> {
  await rail(page).getByRole('button', { name: section }).click();
  await expect(rail(page).getByRole('button', { name: section })).toHaveAttribute('aria-current', 'page');
  const tabs = page.getByRole('tablist', { name: `${section} хэсгүүд` }).getByRole('tab');
  // By name, not by position: live updates can add a tab (a new room) while the test runs.
  for (const label of await tabs.allTextContents()) {
    const tab = tabs.filter({ hasText: exactText(label) });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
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

const inFlight = new WeakMap<Page, Set<Request>>();

/** Starts counting this page's open requests, leaving out the live-updates stream. */
export function trackRequests(page: Page): void {
  if (inFlight.has(page)) return;
  const open = new Set<Request>();
  inFlight.set(page, open);
  page.on('request', (r) => {
    if (!new URL(r.url()).pathname.startsWith('/api/live')) open.add(r);
  });
  page.on('requestfinished', (r) => open.delete(r));
  page.on('requestfailed', (r) => open.delete(r));
}

/**
 * Like waitForLoadState('networkidle'), but the live-updates stream does not count: /staff and
 * /doctor keep GET /api/live open on purpose, so the network is never idle there.
 */
export async function networkSettled(page: Page, quietMs = 500, timeoutMs = 30_000): Promise<void> {
  trackRequests(page);
  const open = inFlight.get(page) ?? new Set<Request>();
  await page.waitForLoadState('load');
  const deadline = Date.now() + timeoutMs;
  let quietSince = Date.now();
  while (Date.now() < deadline) {
    if (open.size > 0) quietSince = Date.now();
    else if (Date.now() - quietSince >= quietMs) return;
    await page.waitForTimeout(50);
  }
  throw new Error(`Сүлжээ ${timeoutMs} мс-д тайван болсонгүй: ${[...open].map((r) => r.url()).join(', ')}`);
}
