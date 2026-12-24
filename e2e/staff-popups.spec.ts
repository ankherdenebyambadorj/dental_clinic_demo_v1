import { createHash } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { openAs, rail } from './support/staff';

/**
 * Round 5: every popup, menu and sheet closes on a click outside it, on Esc, and when an item is
 * picked: /staff, /doctor, the website, /book and /app.
 */
const REAL = 'http://localhost:5175';
const PHONE = { width: 390, height: 844 };
const PATIENT = { id: '60000000-0000-4000-8000-0000000000f5', phone: '99003305' };
const PATIENT_EMAIL = 'e2e.popups.patient@example.com';

/** The user id the development verifier gives this e-mail (server/auth/verifier.ts). */
function devUserId(email: string): string {
  const h = createHash('sha256').update(email).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

test.beforeAll(async () => {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query(
      `insert into public.patients (id, full_name, phone) values ($1, 'Туршилт Цонх', $2) on conflict (id) do nothing`,
      [PATIENT.id, PATIENT.phone],
    );
    await client.query(
      `insert into public.patient_accounts (auth_user_id, email, phone, full_name, status, patient_id)
       values ($1, $2, $3, 'Туршилт Цонх', 'linked', $4) on conflict (auth_user_id) do nothing`,
      [devUserId(PATIENT_EMAIL), PATIENT_EMAIL, PATIENT.phone, PATIENT.id],
    );
  } finally {
    await client.end();
  }
});

/** A point on the page outside the box, so the click lands on the page, not on the popup. */
async function clickOutside(page: Page, popup: Locator): Promise<void> {
  const box = await popup.boundingBox();
  const view = page.viewportSize();
  if (!box || !view) throw new Error('Цонхны байрлал олдсонгүй');
  const below = box.y + box.height + 12;
  const y = below < view.height - 4 ? below : Math.max(4, box.y - 12);
  const x = box.x > 40 ? 12 : Math.min(view.width - 12, box.x + box.width + 12);
  await page.mouse.click(x, y);
}

for (const layout of ['wide', 'phone'] as const) {
  test(`/staff (${layout}): бүртгэлийн цэс гадна дарахад, Esc-д, сонголт хийхэд хаагдана`, async ({ page }) => {
    if (layout === 'phone') await page.setViewportSize(PHONE);
    const errors = await openAs(page, 'admin');
    const chip = page.getByTestId('user-chip');
    const menu = page.getByRole('menu');

    await chip.click();
    await expect(menu).toBeVisible();
    await clickOutside(page, menu);
    await expect(menu).toBeHidden();
    await expect(chip).toHaveAttribute('aria-expanded', 'false');

    await chip.click();
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();

    await chip.click();
    await menu.getByRole('menuitem', { name: 'Профайл' }).click();
    await expect(menu).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: 'Профайл' })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('/staff утсан дээр: хайлтын цонх гадна дарахад, Esc-д хаагдана', async ({ page }) => {
  await page.setViewportSize(PHONE);
  const errors = await openAs(page, 'reception');
  const open = page.getByRole('button', { name: 'Өвчтөн хайх' });
  const box = page.getByRole('searchbox', { name: 'Өвчтөн, утас хайх' });
  await open.click();
  await expect(box).toBeVisible();
  await clickOutside(page, box);
  await expect(box).toBeHidden();
  await open.click();
  await expect(box).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  expect(errors).toEqual([]);
});

test('/staff цонх (шинэ захиалга): Esc болон гадна талын бүдэг хэсэгт дарахад хаагдана', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const errors = await openAs(page, 'reception');
  await rail(page).getByRole('button', { name: 'Захиалга' }).click();
  const start = page.getByRole('button', { name: '+ Шинэ захиалга' });
  const dialog = page.getByRole('dialog');
  await start.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await start.click();
  await expect(dialog).toBeVisible();
  await clickOutside(page, dialog);
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});

test('/doctor доороос гарах цонх: Esc болон гадна дарахад хаагдана', async ({ page }) => {
  await page.setViewportSize(PHONE);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('dev-auth-email', 'demo.doctor1@example.com'));
  await page.goto(`${REAL}/doctor`);
  await page.getByRole('button', { name: 'Өвчтөн', exact: true }).first().click();
  await page.getByTestId('patient-list').getByRole('button').first().click();
  const edit = page.getByRole('button', { name: 'Харшил засах' });
  const sheet = page.getByRole('dialog', { name: 'Харшил' });
  await edit.click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await edit.click();
  await expect(sheet).toBeVisible();
  await clickOutside(page, sheet);
  await expect(sheet).toBeHidden();
  expect(errors).toEqual([]);
});

test('/app доороос гарах цонх: Esc болон гадна дарахад хаагдана', async ({ page }) => {
  await page.setViewportSize(PHONE);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((e) => localStorage.setItem('dev-auth-email', e), PATIENT_EMAIL);
  await page.addInitScript(() => localStorage.setItem('app-install-guide-seen', '1'));
  await page.goto(`${REAL}/app/payments`);
  const how = page.getByRole('button', { name: 'Хэрхэн төлөх вэ?' });
  const sheet = page.getByRole('dialog', { name: 'Хэрхэн төлөх вэ?' });
  await how.click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await how.click();
  await expect(sheet).toBeVisible();
  await clickOutside(page, sheet);
  await expect(sheet).toBeHidden();
  expect(errors).toEqual([]);
});

for (const path of ['/', '/book']) {
  test(`вэбсайт ${path} утсан дээр: цэс гадна дарахад, Esc-д, хуудас сонгоход хаагдана`, async ({ page }) => {
    await page.setViewportSize(PHONE);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${REAL}${path}`);
    const burger = page.getByRole('button', { name: 'Цэс нээх' });
    const menu = page.getByTestId('site-menu');
    if (!(await burger.isVisible())) test.skip(true, `${path}: цэсний товч байхгүй`);

    await burger.click();
    await expect(menu).toBeVisible();
    await clickOutside(page, menu);
    await expect(menu).toBeHidden();

    await burger.click();
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(burger).toBeFocused();

    await burger.click();
    await menu.getByRole('link').first().click();
    await expect(menu).toBeHidden();
    expect(errors).toEqual([]);
  });
}
