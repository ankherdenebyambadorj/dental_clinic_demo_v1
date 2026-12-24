import { expect, test, type Browser, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { openAs, rail } from './support/staff';

// Step 2D.1 option A, kept by round 2 change 8 as the fallback: a 6-digit code from reception (fake data).
test.describe.configure({ mode: 'serial' });

const REAL = 'http://localhost:5175';
const PATIENT = { id: '60000000-0000-4000-8000-0000000021d1', name: 'Туршилт Кодоор', phone: '99002101' };

async function sql(text: string, values: unknown[] = []): Promise<void> {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query(text, values);
  } finally {
    await client.end();
  }
}

test.beforeAll(async () => {
  await sql(`insert into public.patients (id, full_name, phone) values ($1, $2, $3) on conflict (id) do nothing`, [
    PATIENT.id,
    PATIENT.name,
    PATIENT.phone,
  ]);
});

test.afterAll(async () => {
  // Other specs share this database: back to the default (off).
  await sql(`update public.settings set code_sign_in_enabled = false`);
});

async function appPage(browser: Browser, colorScheme: 'light' | 'dark' = 'light') {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.addInitScript(() => localStorage.setItem('app-install-guide-seen', '1'));
  return { page, errors };
}

async function codeFor(page: Page): Promise<string> {
  await page.goto(`${REAL}/staff#/patients/all/${PATIENT.id}`);
  await page.getByRole('button', { name: 'Нэвтрэх код (6 орон)' }).click();
  const code = ((await page.getByTestId('link-code').textContent()) ?? '').replace(/\D/g, '');
  expect(code).toMatch(/^\d{6}$/);
  return code;
}

test('унтраалттай үед /app-д кодоор нэвтрэх хэсэг, Google товч, ресепшнд код гаргах товч байхгүй', async ({
  browser,
  page,
}) => {
  const { page: app, errors } = await appPage(browser);
  await app.goto(`${REAL}/app`);
  await expect(app.getByTestId('clinic-name')).toBeVisible();
  await expect(app.getByRole('button', { name: 'Google-ээр нэвтрэх' })).toHaveCount(0);
  await expect(app.getByTestId('code-sign-in')).toHaveCount(0);
  expect(errors).toEqual([]);
  const staffErrors = await openAs(page, 'reception');
  await page.goto(`${REAL}/staff#/patients/all/${PATIENT.id}`);
  await expect(page.getByTestId('patient-record')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Апп холбох код' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Нэвтрэх код (6 орон)' })).toHaveCount(0);
  expect(staffErrors).toEqual([]);
});

test('админ асаана', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tablist', { name: 'Профайл хэсгүүд' }).getByRole('tab', { name: 'Эмнэлэг' }).click();
  const card = page.getByTestId('code-sign-in-card');
  await card.getByRole('switch', { name: 'Ресепшний 6 оронтой кодоор нэвтрэх' }).click();
  await expect(page.getByTestId('toast').first()).toContainText('Хадгаллаа');
  await expect(card).toContainText('Allow anonymous sign-ins');
  if (process.env.SCREENSHOTS)
    await card.screenshot({ path: 'docs/screenshots/2d1/admin-switch-1440.jpg', quality: 70, animations: 'disabled' });
  expect(errors).toEqual([]);
});

test('ресепшний 6 оронтой кодоор Google-гүй нэвтэрч, өөрийн мэдээллээ харна', async ({ browser, page }) => {
  const staffErrors = await openAs(page, 'reception');
  const code = await codeFor(page);
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: 'docs/screenshots/2d1/staff-code-1440.jpg', quality: 70, animations: 'disabled' });
  expect(staffErrors).toEqual([]);

  const { page: app, errors } = await appPage(browser);
  await app.goto(`${REAL}/app`);
  const form = app.getByTestId('code-sign-in');
  await form.getByRole('textbox', { name: 'Нэвтрэх код' }).fill(code);
  if (process.env.SCREENSHOTS)
    await app.screenshot({
      path: 'docs/screenshots/2d1/app-sign-in-390-light.jpg',
      quality: 70,
      animations: 'disabled',
    });
  await form.getByRole('button', { name: 'Кодоор нэвтрэх' }).click();
  // Signed in: the Canva "Миний цагууд" page with the patient's own name.
  await expect(app.getByRole('heading', { name: 'Миний цагууд' })).toBeVisible();
  await expect(app.locator('body')).toContainText(PATIENT.name);
  await app.goto(`${REAL}/app/profile`);
  await expect(app.getByTestId('code-session-note')).toBeVisible();
  // The same code does not work twice.
  const { page: other, errors: otherErrors } = await appPage(browser);
  await other.goto(`${REAL}/app`);
  await other.getByTestId('code-sign-in').getByRole('textbox', { name: 'Нэвтрэх код' }).fill(code);
  await other.getByRole('button', { name: 'Кодоор нэвтрэх' }).click();
  const screen = other.getByTestId('code-link');
  await expect(screen.getByRole('alert')).toContainText('Код буруу эсвэл хугацаа нь дууссан');
  if (process.env.SCREENSHOTS)
    await other.screenshot({
      path: 'docs/screenshots/2d1/app-wrong-code-390.jpg',
      quality: 70,
      animations: 'disabled',
    });
  expect(errors).toEqual([]);
  // Only the expected refusal: the used code.
  expect(otherErrors).toEqual([
    '400 /api/me/sign-in-code',
    'Failed to load resource: the server responded with a status of 400 (Bad Request)',
  ]);
});

test('харанхуй горим: кодоор нэвтрэх хуудас алдаагүй, хэвтээ гүйлгэхгүй', async ({ browser }) => {
  const { page, errors } = await appPage(browser, 'dark');
  await page.goto(`${REAL}/app`);
  await expect(page.getByTestId('code-sign-in')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  if (process.env.SCREENSHOTS)
    await page.screenshot({
      path: 'docs/screenshots/2d1/app-sign-in-390-dark.jpg',
      quality: 70,
      animations: 'disabled',
    });
  expect(errors).toEqual([]);
});
