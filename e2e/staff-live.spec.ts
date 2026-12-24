import { expect, test } from '@playwright/test';
import { EMAILS, openAs, rail } from './support/staff';

/**
 * Round 5: live updates. A change made on one role's screen shows on the other roles' open screens
 * without a reload (server-sent events from /api/live). Real server, fake data only.
 */
const REAL = 'http://localhost:5175';
const as = (email: string) => ({ Authorization: `Bearer dev:${email}` });

test('админы мэдэгдэл ресепшн болон эмчийн нээлттэй дэлгэцэнд дахин ачаалахгүйгээр гарна', async ({ browser }) => {
  const reception = await (await browser.newContext()).newPage();
  const receptionErrors = await openAs(reception, 'reception');
  const doctor = await (await browser.newContext()).newPage();
  const doctorErrors: string[] = [];
  doctor.on('pageerror', (e) => doctorErrors.push(e.message));
  await doctor.addInitScript((email) => localStorage.setItem('dev-auth-email', email), EMAILS.doctor);
  await doctor.goto(`${REAL}/doctor`);
  await expect(doctor.getByTestId('doctor-announcements')).toBeVisible();
  // Both screens are open now; nothing reloads them from here on.
  await reception.evaluate(() => ((window as unknown as { liveMark: number }).liveMark = 1));
  await doctor.evaluate(() => ((window as unknown as { liveMark: number }).liveMark = 1));

  const title = `Шууд шинэчлэл ${Date.now()}`;
  const posted = await reception.request.post(`${REAL}/api/announcements`, {
    headers: as(EMAILS.admin),
    data: { title, body: 'Туршилтын мэдэгдэл: бүх дэлгэцэнд шууд харагдана.' },
  });
  expect(posted.ok()).toBe(true);

  await expect(reception.getByTestId('announcement').filter({ hasText: title })).toBeVisible({ timeout: 10_000 });
  await expect(doctor.getByTestId('doctor-announcements')).toContainText(title, { timeout: 10_000 });
  expect(await reception.evaluate(() => (window as unknown as { liveMark?: number }).liveMark)).toBe(1);
  expect(await doctor.evaluate(() => (window as unknown as { liveMark?: number }).liveMark)).toBe(1);
  expect(receptionErrors).toEqual([]);
  expect(doctorErrors).toEqual([]);
});

test('ресепшний бүртгэсэн өвчтөн админы нээлттэй өвчтөний жагсаалтад шууд гарна', async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage();
  const errors = await openAs(admin, 'admin');
  await rail(admin).getByRole('button', { name: 'Өвчтөн' }).click();
  const list = admin.getByTestId('patient-list');
  await expect(list).toBeVisible();
  await admin.evaluate(() => ((window as unknown as { liveMark: number }).liveMark = 1));

  const name = `Шууд Туршилт ${String(Date.now()).slice(-4)}`;
  const created = await admin.request.post(`${REAL}/api/patients`, {
    headers: as(EMAILS.reception),
    data: { fullName: name, phone: `9${String(Date.now()).slice(-7)}`, confirmDuplicate: true },
  });
  expect(created.status()).toBe(201);

  await expect(list.getByTestId('patient-row').filter({ hasText: name })).toBeVisible({ timeout: 10_000 });
  expect(await admin.evaluate(() => (window as unknown as { liveMark?: number }).liveMark)).toBe(1);
  expect(errors).toEqual([]);
});

test('урсгал тасарвал дахин холбогдож, алдсан өөрчлөлтөө ачаална; таб руу буцахад шинэчилнэ', async ({ browser }) => {
  const reception = await (await browser.newContext()).newPage();
  // No stream at first (as after a network drop): the screen keeps trying with a growing pause.
  let blocked = true;
  await reception.route('**/api/live', (route) => (blocked ? route.abort() : route.continue()));
  const errors = await openAs(reception, 'reception');
  const title = `Дахин холболт ${Date.now()}`;
  const posted = await reception.request.post(`${REAL}/api/announcements`, {
    headers: as(EMAILS.admin),
    data: { title, body: 'Холболт тасарсан үеийн өөрчлөлт.' },
  });
  expect(posted.ok()).toBe(true);
  blocked = false;
  await expect(reception.getByTestId('announcement').filter({ hasText: title })).toBeVisible({ timeout: 20_000 });

  // Fallback: coming back to the tab loads again.
  const second = `Таб руу буцах ${Date.now()}`;
  await reception.unroute('**/api/live');
  await reception.route('**/api/live', (route) => route.abort());
  await reception.request.post(`${REAL}/api/announcements`, {
    headers: as(EMAILS.admin),
    data: { title: second, body: 'Таб идэвхжихэд ачаална.' },
  });
  await reception.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(reception.getByTestId('announcement').filter({ hasText: second })).toBeVisible({ timeout: 10_000 });
  // The refused /api/live requests are the test's own doing.
  expect(errors.filter((e) => !e.startsWith('Failed to load resource'))).toEqual([]);
});
