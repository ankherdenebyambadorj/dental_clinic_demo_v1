import { createHash } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { openAs, rail } from './support/staff';

// Step 3B reports and money on the real server (fake QPay) and a local database, all fake data.
test.describe.configure({ mode: 'serial' });

const REAL = 'http://localhost:5175';
const PATIENT = { id: '60000000-0000-4000-8000-0000000003b1', name: 'Туршилт Төлбөр', phone: '99003201' };
const INVOICE = '80000000-0000-4000-8000-0000000003b1';
const APP_INVOICE = '80000000-0000-4000-8000-0000000003b2';
const PATIENT_EMAIL = 'e2e.qpay.patient@example.com';

/** The development sign-in's user id for an e-mail (server/auth/verifier.ts). */
function devUserId(email: string): string {
  const h = createHash('sha256').update(email).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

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
  await sql(
    `insert into public.invoices (id, patient_id, total) values ($1, $3, 120000), ($2, $3, 80000) on conflict (id) do nothing`,
    [INVOICE, APP_INVOICE, PATIENT.id],
  );
  await sql(
    `insert into public.patient_accounts (auth_user_id, email, phone, full_name, status, patient_id)
     values ($1, $2, $3, $4, 'linked', $5) on conflict (auth_user_id) do nothing`,
    [devUserId(PATIENT_EMAIL), PATIENT_EMAIL, PATIENT.phone, PATIENT.name, PATIENT.id],
  );
});

test.afterAll(async () => {
  // Other specs share this database: QPay goes back to its default (off).
  await sql(`update public.settings set qpay_enabled = false`);
});

const profileTab = async (page: Page, name: string) => {
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tablist', { name: 'Профайл хэсгүүд' }).getByRole('tab', { name }).click();
};

test('QPay унтраалттай үед QR товч, /app-ын төлөх товч харагдахгүй; админ асаана', async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  const errors = await openAs(page, 'reception');
  await page.goto(`${REAL}/staff#/payments/all/${INVOICE}`);
  await expect(page.getByTestId('payment-form')).toBeVisible();
  await expect(page.getByRole('button', { name: 'QPay QR' })).toHaveCount(0);
  expect(errors).toEqual([]);
  const app = await appPage(browser);
  await app.goto(`${REAL}/app/payments`);
  await expect(app.getByTestId('invoice').first()).toBeVisible();
  await expect(app.getByRole('button', { name: 'QPay-ээр төлөх' })).toHaveCount(0);
  expect(appErrors(app)).toEqual([]);

  const admin = await (await browser.newContext()).newPage();
  const adminErrors = await openAs(admin, 'admin');
  await profileTab(admin, 'Эмнэлэг');
  const card = admin.getByTestId('external-services');
  await expect(card).toContainText('Туршилтын горим');
  await card.getByRole('switch', { name: 'QPay төлбөр' }).or(card.getByLabel('QPay төлбөр')).first().click();
  await expect(admin.getByTestId('toast').first()).toContainText('Хадгаллаа');
  await shot(admin, 'external-services');
  expect(adminErrors).toEqual([]);
});

test('ресепшн нэхэмжлэх дээр QPay QR гаргана; төлбөр орвол автоматаар бүртгэгдэж үлдэгдэл 0 болно', async ({
  browser,
}) => {
  const page = await (await browser.newContext()).newPage();
  const errors = await openAs(page, 'reception');
  await page.goto(`${REAL}/staff#/payments/all/${INVOICE}`);
  await page.getByRole('button', { name: 'QPay QR' }).click();
  const panel = page.getByTestId('qpay-panel');
  await expect(panel.getByRole('img', { name: 'QPay QR код' })).toBeVisible();
  await expect(panel).toContainText('120,000₮');
  await shot(page, 'invoice-qpay');
  await panel.getByRole('button', { name: /Туршилтын төлбөр/ }).click();
  await expect(panel).toHaveAttribute('data-status', 'paid');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('payment-history')).toContainText('QPay · 120,000₮');
  await expect(page.getByTestId('payment-form')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('өвчтөн /app-аас нэхэмжлэхээ QPay-ээр төлнө', async ({ browser }) => {
  const page = await appPage(browser);
  await page.goto(`${REAL}/app/payments`);
  const invoice = page.getByTestId('invoice').filter({ hasText: '80,000₮' });
  await invoice.getByRole('button', { name: 'QPay-ээр төлөх' }).click();
  const panel = page.getByTestId('qpay-panel');
  await expect(panel.getByRole('img', { name: 'QPay QR код' })).toBeVisible();
  if (process.env.SCREENSHOTS) await page.screenshot({ path: 'docs/screenshots/3b/app-qpay-390.jpg', quality: 70 });
  await panel.getByRole('button', { name: /Туршилтын төлбөр/ }).click();
  await expect(panel).toHaveAttribute('data-status', 'paid');
  await expect(page.getByTestId('total-balance')).toHaveText('0₮');
  expect(appErrors(page)).toEqual([]);
});

test('ресепшн өдрийн бэлэн мөнгийг тоолно: зөрүүтэй бол шалтгаан шаардана, зөрүү хадгалагдана', async ({ page }) => {
  const errors = await openAs(page, 'reception');
  await rail(page).getByRole('button', { name: 'Төлбөр' }).click();
  await page.getByRole('tablist', { name: 'Төлбөр хэсгүүд' }).getByRole('tab', { name: 'Өдрийн хаалт' }).click();
  const card = page.getByTestId('cash-count');
  await card.getByLabel('Тоолсон бэлэн мөнгө').fill('5000');
  await card.getByRole('button', { name: 'Өдрийг хаах' }).click();
  await expect(card.getByRole('alert').or(card.locator('.note-bad')).first()).toContainText('шалтгаан');
  await card.getByLabel('Зөрүүний шалтгаан').fill('Туршилтын зөрүү');
  await card.getByRole('button', { name: 'Өдрийг хаах' }).click();
  await expect(card.getByTestId('cash-closed')).toContainText('Туршилтын зөрүү');
  await shot(page, 'cash-count');
  // Only the expected refusal: closing without a reason for the difference.
  expect(errors).toEqual([
    '400 /api/cash-closings',
    'Failed to load resource: the server responded with a status of 400 (Bad Request)',
  ]);
});

test('админ эмчид шимтгэл тохируулж, сарын цалинг бодож, тайланг Excel-ээр татна', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await profileTab(page, 'Тайлан, цалин');
  const pay = page.getByTestId('doctor-pay');
  const row = pay.getByTestId('pay-row').filter({ hasText: 'Демо Эмч Болд' });
  await row.getByLabel('Демо Эмч Болд: шимтгэлийн хувь').fill('25');
  await row.getByLabel('Демо Эмч Болд: цагийн хөлс').fill('8000');
  await row.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(page.getByTestId('toast').first()).toContainText('Хадгаллаа');
  await pay.getByRole('button', { name: 'Сарын цалин бодож хадгалах' }).click();
  await expect(pay).toContainText('Сүүлд хадгалсан');
  await expect(page.getByTestId('monthly-report').first()).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByTestId('export-card').getByRole('button', { name: 'Excel (.xlsx)' }).click();
  expect((await download).suggestedFilename()).toMatch(/^tailan-\d{4}-\d{2}\.xlsx$/);
  expect(errors).toEqual([]);
});

let lastApp: string[] = [];
const appErrors = (_page: Page) => lastApp;

async function appPage(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  lastApp = [];
  page.on('console', (m) => m.type() === 'error' && lastApp.push(m.text()));
  page.on('pageerror', (e) => lastApp.push(e.message));
  page.on('response', (r) => r.status() >= 400 && lastApp.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.addInitScript((e) => localStorage.setItem('dev-auth-email', e), PATIENT_EMAIL);
  await page.addInitScript(() => localStorage.setItem('app-install-guide-seen', '1'));
  return page;
}

async function shot(page: Page, name: string): Promise<void> {
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: `docs/screenshots/3b/${name}-1440.jpg`, quality: 70, animations: 'disabled' });
}

const MODES = [
  { width: 1440, height: 900, scheme: 'light' },
  { width: 1440, height: 900, scheme: 'dark' },
  { width: 390, height: 844, scheme: 'light' },
  { width: 390, height: 844, scheme: 'dark' },
] as const;

for (const mode of MODES) {
  test(`${mode.width}px, ${mode.scheme === 'dark' ? 'харанхуй' : 'цайвар'}: тайлан, мөнгөний шинэ дэлгэцүүд алдаагүй`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: mode.width, height: mode.height },
      colorScheme: mode.scheme,
    });
    const page = await context.newPage();
    const errors = await openAs(page, 'admin');
    const screens: [string, () => Promise<void>][] = [
      ['reports', () => profileTab(page, 'Тайлан, цалин')],
      [
        'day-closing',
        async () => {
          await rail(page).getByRole('button', { name: 'Төлбөр' }).click();
          await page
            .getByRole('tablist', { name: 'Төлбөр хэсгүүд' })
            .getByRole('tab', { name: 'Өдрийн хаалт' })
            .click();
        },
      ],
    ];
    for (const [name, open] of screens) {
      await open();
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${name}: хэвтээ гүйлгэх`).toBeLessThanOrEqual(0);
      if (process.env.SCREENSHOTS) {
        await page.screenshot({
          path: `docs/screenshots/3b/${name}-${mode.width}-${mode.scheme}.jpg`,
          fullPage: true,
          quality: 70,
        });
      }
    }
    expect(errors).toEqual([]);
    await context.close();
  });
}
