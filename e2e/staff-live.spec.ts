import { expect, test } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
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

test('урсгал тасарвал дахин холбогдож, алдсан өөрчлөлтөө ачаална; нуугдсан таб буцаж харагдахад шинэчилнэ', async ({
  browser,
}) => {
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

  // A hidden tab skips live reloads; showing it again loads what it missed.
  const second = `Таб руу буцах ${Date.now()}`;
  const setHidden = (hidden: boolean) =>
    reception.evaluate((h) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await setHidden(true);
  await reception.request.post(`${REAL}/api/announcements`, {
    headers: as(EMAILS.admin),
    data: { title: second, body: 'Таб идэвхжихэд ачаална.' },
  });
  await reception.waitForTimeout(3_000);
  await expect(reception.getByTestId('announcement').filter({ hasText: second })).toHaveCount(0);
  await setHidden(false);
  await expect(reception.getByTestId('announcement').filter({ hasText: second })).toBeVisible({ timeout: 10_000 });
  // The refused /api/live requests are the test's own doing.
  expect(errors.filter((e) => !e.startsWith('Failed to load resource'))).toEqual([]);
});

/** A weekday 20-40 days ahead that this person has not asked for yet. */
async function freeDay(email: string): Promise<string> {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query<{ day: string }>(
      `select to_char(d, 'YYYY-MM-DD') as day
         from generate_series((now() at time zone 'Asia/Ulaanbaatar')::date + 20,
                              (now() at time zone 'Asia/Ulaanbaatar')::date + 40, interval '1 day') d
        where extract(dow from d) between 1 and 5
          and not exists (select 1 from public.staff_requests r join public.staff s on s.id = r.staff_id
                           where s.email = $1 and r.work_date = d::date)
        order by d limit 1`,
      [email],
    );
    return rows[0].day;
  } finally {
    await client.end();
  }
}

test('ресепшний чөлөөний хүсэлт админы хонхонд шууд ирж, хариу нь ресепшний хонхонд очно', async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage();
  const adminErrors = await openAs(admin, 'admin');
  const reception = await (await browser.newContext()).newPage();
  const receptionErrors = await openAs(reception, 'reception');
  const day = await freeDay(EMAILS.reception);
  const reason = `Шууд хонх ${Date.now()}`;

  await rail(reception).getByRole('button', { name: 'Профайл' }).click();
  await reception
    .getByRole('tablist', { name: 'Профайл хэсгүүд' })
    .getByRole('tab', { name: 'Хуваарь, чөлөө' })
    .click();
  const form = reception.getByTestId('request-form');
  await form.getByLabel('Өдөр').fill(day);
  await form.getByLabel('Шалтгаан').fill(reason);
  await form.getByRole('button', { name: 'Хүсэлт илгээх' }).click();
  await expect(reception.getByTestId('my-request').filter({ hasText: reason })).toBeVisible();

  // The admin's open screen: the red dot comes on and the bell lists the request, no reload.
  await expect(admin.getByTestId('bell-dot')).toBeVisible({ timeout: 10_000 });
  await admin.getByTestId('bell').click();
  const panel = admin.getByRole('dialog', { name: 'Мэдэгдлүүд' });
  const item = panel.getByTestId('bell-item').filter({ hasText: reason });
  await expect(item).toContainText('Чөлөөний хүсэлт');
  await expect(item).toHaveAttribute('data-new', '1');
  await item.click();
  await expect(panel).toBeHidden();
  const request = admin.getByTestId('staff-request').filter({ hasText: reason });
  await request.getByLabel('Шийдвэрийн тайлбар').fill('Тэр өдөр ачаалалтай');
  await request.getByRole('button', { name: 'Татгалзах' }).click();
  await expect(request).toContainText('Татгалзсан');

  // The answer reaches reception's open screen the same way.
  await reception.getByTestId('bell').click();
  const answer = reception
    .getByRole('dialog', { name: 'Мэдэгдлүүд' })
    .getByTestId('bell-item')
    .filter({ hasText: 'Чөлөөний хүсэлт татгалзагдлаа' })
    .filter({ hasText: 'Тэр өдөр ачаалалтай' });
  await expect(answer).toBeVisible({ timeout: 10_000 });
  expect(adminErrors).toEqual([]);
  expect(receptionErrors).toEqual([]);
});

for (const role of ['admin', 'reception', 'doctor'] as const) {
  test(`хонх (${role}): дарахад самбар нээгдэж, "Бүгдийг харсан" улаан цэгийг унтраана`, async ({ browser }) => {
    const page = await (await browser.newContext()).newPage();
    const errors = await openAs(page, role);
    const title = `Хонхны шалгалт ${role} ${Date.now()}`;
    const posted = await page.request.post(`${REAL}/api/announcements`, {
      headers: as(role === 'admin' ? EMAILS.reception : EMAILS.admin),
      data: { title, body: 'Хонхонд гарна.' },
    });
    // Only the admin posts announcements; for the admin's own bell another source is used.
    if (role === 'admin') {
      expect(posted.status()).toBe(403);
      const sent = await page.request.post(`${REAL}/api/staff-requests`, {
        headers: as(EMAILS.reception),
        data: { kind: 'leave', workDate: await freeDay(EMAILS.reception), reason: title },
      });
      expect(sent.status()).toBe(201);
    } else {
      expect(posted.ok()).toBe(true);
    }
    const bell = page.getByTestId('bell');
    await expect(page.getByTestId('bell-dot')).toBeVisible({ timeout: 10_000 });
    await bell.click();
    const panel = page.getByRole('dialog', { name: 'Мэдэгдлүүд' });
    await expect(panel.getByTestId('bell-item').filter({ hasText: title })).toBeVisible();
    if (process.env.SCREENSHOTS) {
      await page.screenshot({ path: `docs/screenshots/r5/bell-${role}-1366.jpg`, quality: 70 });
    }
    await panel.getByRole('button', { name: 'Бүгдийг харсан' }).click();
    await expect(page.getByTestId('bell-dot')).toHaveCount(0);
    await expect(bell).toHaveAttribute('aria-label', 'Мэдэгдэл');
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    // A click anywhere outside the panel closes it too.
    await bell.click();
    await expect(panel).toBeVisible();
    await page.getByRole('heading', { level: 1 }).click();
    await expect(panel).toBeHidden();
    await expect(bell).toHaveAttribute('aria-expanded', 'false');
    // Seen stays seen after a reload.
    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Үндсэн цэс' })).toBeVisible();
    await page.getByTestId('bell').click();
    await expect(
      page.getByRole('dialog', { name: 'Мэдэгдлүүд' }).getByTestId('bell-item').filter({ hasText: title }),
    ).not.toHaveAttribute('data-new', '1');
    expect(errors.filter((e) => !e.startsWith('403 '))).toEqual([]);
  });
}
