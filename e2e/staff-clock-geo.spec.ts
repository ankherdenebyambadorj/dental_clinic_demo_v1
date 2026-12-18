import { expect, test, type Browser, type Page } from '@playwright/test';
import { CLINIC_POINT } from './global-setup';
import { openAs, openWithEmail, rail } from './support/staff';

const REAL = 'http://localhost:5175';
const DOCTOR_2 = 'demo.doctor2@example.com';
const DOCTOR_3 = 'demo.doctor3@example.com';
const AT_CLINIC = { ...CLINIC_POINT, accuracy: 20 };
/** About 1.1 km north of the fake clinic point. */
const AWAY = { latitude: CLINIC_POINT.latitude + 0.01, longitude: CLINIC_POINT.longitude, accuracy: 20 };
const shots = !!process.env.SCREENSHOTS;
const as = (email: string) => ({ Authorization: `Bearer dev:${email}` });

/** A browser with the given location allowed, or with location not allowed. */
const context = (browser: Browser, geolocation?: typeof AT_CLINIC) =>
  browser.newContext(geolocation ? { geolocation, permissions: ['geolocation'] } : {});

const profileTab = async (page: Page, name: string) => {
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tablist', { name: 'Профайл хэсгүүд' }).getByRole('tab', { name }).click();
};

test('нэвтэрмэгц эмнэлэг дээр бол ирц автоматаар бүртгэгдэж, гарахад явсан цаг бүртгэгдэнэ', async ({ browser }) => {
  const page = await (await context(browser, AT_CLINIC)).newPage();
  const errors = await openWithEmail(page, DOCTOR_2);
  const clock = page.getByTestId('clock-card');
  await expect(clock).toContainText('Эмнэлэгт ирснийг автоматаар бүртгэлээ.');
  await expect(clock.getByRole('button', { name: 'Явлаа' })).toBeVisible();
  if (shots) {
    await page.waitForTimeout(600); // screenshot only: let the button colour transition finish
    await page.screenshot({ path: 'docs/screenshots/r2c/auto-clock-in-1440.jpg', quality: 80 });
  }

  await page.getByTestId('user-chip').click();
  await page.getByRole('menuitem', { name: 'Гарах' }).click();
  await expect
    .poll(async () => (await (await page.request.get(`${REAL}/api/clock`, { headers: as(DOCTOR_2) })).json()).open)
    .toBeNull();
  expect(errors).toEqual([]);
});

test('эмнэлгээс гадна бол автомат ирц бүртгэгдэхгүй, шалтгааныг хэлнэ', async ({ browser }) => {
  const page = await (await context(browser, AWAY)).newPage();
  const errors = await openWithEmail(page, DOCTOR_3);
  const clock = page.getByTestId('clock-card');
  await expect(clock.getByRole('alert')).toContainText('Автомат ирц: Та эмнэлэг дээр байхгүй');
  await expect(clock).toContainText('Ирц бүртгээгүй');
  if (shots) await page.screenshot({ path: 'docs/screenshots/r2c/outside-1440.jpg', quality: 80 });
  // Only the expected refusal from the server.
  expect(errors.filter((e) => !e.includes('403'))).toEqual([]);
  expect(errors).toContain('403 /api/clock/in');
});

test('байршлын зөвшөөрөл өгөөгүй бол ирц бүртгэгдэхгүй, яах ёстойг хэлнэ', async ({ browser }) => {
  const page = await (await context(browser)).newPage();
  const errors = await openWithEmail(page, DOCTOR_3);
  const clock = page.getByTestId('clock-card');
  await expect(clock.getByRole('alert')).toContainText('Байршлын зөвшөөрөл өгөөгүй');
  await clock.getByRole('button', { name: 'Ирлээ' }).click();
  await expect(clock.getByRole('alert')).toContainText('Хөтчийн тохиргооноос');
  await expect(clock).toContainText('Ирц бүртгээгүй');
  expect(errors).toEqual([]);
});

test('админ салбарын ирцийн байршил, радиусыг тохируулж, автоматаар хаагдсан ирцийг шалтгаантай засна', async ({
  browser,
}) => {
  const page = await (await context(browser)).newPage();
  const errors = await openAs(page, 'admin');
  await profileTab(page, 'Эмнэлэг');
  const branches = page.getByTestId('branches-card');
  const main = branches.getByRole('listitem').filter({ hasText: 'Ирц: 100 м радиус' }).first();
  await main.getByRole('button', { name: 'Засах' }).click();
  const fields = page.getByTestId('branch-clock');
  await expect(fields.getByLabel('Ирцийн өргөрөг')).toHaveValue(String(CLINIC_POINT.latitude));
  await fields.getByLabel('Ирцийн радиус').fill('150');
  if (shots) {
    await fields.scrollIntoViewIfNeeded();
    await page.waitForTimeout(600); // screenshot only: let the dialog's opening animation finish
    await page.getByRole('dialog').screenshot({ path: 'docs/screenshots/r2c/branch-clock-1440.jpg', quality: 80 });
  }
  await page.getByRole('dialog').getByRole('button', { name: 'Хадгалах' }).click();
  await expect(branches).toContainText('Ирц: 150 м радиус');

  // Yesterday's shift was left open: it is closed at closing time and flagged.
  await profileTab(page, 'Хүсэлт, ирц');
  const yesterday = new Date(Date.now() + 8 * 3600_000 - 24 * 3600_000).toISOString().slice(0, 7);
  await page.getByTestId('timesheet').locator('input[type="month"]').fill(yesterday);
  const entry = page.getByTestId('time-entry').filter({ hasText: 'Демо Эмч Тэмүүлэн' });
  await expect(entry).toContainText('Автоматаар хаасан');
  await entry.getByRole('button', { name: 'Засах' }).click();
  await entry.getByLabel('Явсан цаг').fill('17:00');
  await entry.getByLabel('Засварын шалтгаан').fill('Явлаа дарахаа мартсан');
  await entry.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(entry).toContainText('Зассан');
  await expect(entry).toContainText('Засварын шалтгаан: Явлаа дарахаа мартсан');
  await expect(entry).toContainText('17:00');
  if (shots) await page.screenshot({ path: 'docs/screenshots/r2c/timesheet-correct-1440.jpg', quality: 80 });
  expect(errors).toEqual([]);
});
