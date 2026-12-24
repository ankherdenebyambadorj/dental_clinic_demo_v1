import { expect, test, type Browser, type Page } from '@playwright/test';
import pg from 'pg';
import { CLINIC_POINT, E2E_DATABASE_URL } from './global-setup';
import { EMAILS, openAs, openWithEmail, rail, workHoursDialog } from './support/staff';

// Step 3A team desk on the real server and a local database, all fake data.
test.describe.configure({ mode: 'serial' });

const REAL = 'http://localhost:5175';
const PATIENT = { id: '60000000-0000-4000-8000-0000000003a1', name: 'Туршилт Цэцэг', phone: '99003101' };
const DOCTOR = { id: '30000000-0000-4000-8000-000000000001', name: 'Демо Эмч Болд' };
const as = (email: string) => ({ Authorization: `Bearer dev:${email}` });
const TITLE = 'Даваа гаригт ариутгалын шалгалт';
let leaveDay = '';

async function sql<T extends pg.QueryResultRow>(text: string, values: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    return (await client.query<T>(text, values)).rows;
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
  // A free weekday 5-13 days ahead for the doctor's leave.
  const [row] = await sql<{ day: string }>(
    `select to_char(d, 'YYYY-MM-DD') as day
       from generate_series((now() at time zone 'Asia/Ulaanbaatar')::date + 5,
                            (now() at time zone 'Asia/Ulaanbaatar')::date + 13, interval '1 day') d
      where extract(dow from d) between 1 and 5
        and not exists (select 1 from public.appointments a where a.doctor_id = $1
                          and (a.starts_at at time zone 'Asia/Ulaanbaatar')::date = d::date)
        and not exists (select 1 from public.staff_requests r where r.staff_id = $1 and r.work_date = d::date)
      order by d desc limit 1`,
    [DOCTOR.id],
  );
  leaveDay = row.day;
});

const profileTab = async (page: Page, name: string) => {
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tablist', { name: 'Профайл хэсгүүд' }).getByRole('tab', { name }).click();
};

test('админ мэдэгдэл тогтоож илгээнэ, ресепшн "Уншсан" дарна, админ хэн уншсаныг харна', async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage();
  const adminErrors = await openAs(admin, 'admin');
  const card = admin.getByTestId('announcements-card');
  await card.getByLabel('Мэдэгдлийн гарчиг').fill(TITLE);
  await card.getByLabel('Мэдэгдлийн текст').fill('Бүх өрөөний ариутгалын бүртгэлийг 09:00 гэхэд бэлдэнэ үү.');
  await card.getByLabel('Дээр тогтоох').check();
  await card.getByRole('button', { name: 'Мэдэгдэл илгээх' }).click();
  const posted = card.getByTestId('announcement').filter({ hasText: TITLE });
  await expect(posted.getByLabel('Тогтоосон')).toBeVisible();

  const reception = await (await browser.newContext()).newPage();
  const receptionErrors = await openAs(reception, 'reception');
  const seen = reception.getByTestId('announcement').filter({ hasText: TITLE });
  await expect(seen).not.toHaveAttribute('data-read', '1');
  // Reception cannot post or pin: no form, and the server refuses.
  await expect(reception.getByLabel('Мэдэгдлийн гарчиг')).toHaveCount(0);
  const refused = await reception.request.post(`${REAL}/api/announcements`, {
    headers: as(EMAILS.reception),
    data: { title: 'Хориотой', body: 'Ресепшн мэдэгдэл илгээх эрхгүй' },
  });
  expect(refused.status()).toBe(403);
  await seen.getByRole('button', { name: 'Уншсан' }).click();
  await expect(seen).toHaveAttribute('data-read', '1');

  await admin.reload();
  const after = admin.getByTestId('announcement').filter({ hasText: TITLE });
  await after.getByText('Уншсан хүмүүс').click();
  await expect(after).toContainText('Демо Ресепшн Номин');
  expect(adminErrors).toEqual([]);
  expect(receptionErrors).toEqual([]);
});

test('ресепшн өвчтөний карт дээр эмчид тэмдэглэл үлдээнэ, эмч /doctor-т уншина', async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  const errors = await openAs(page, 'reception');
  await page.goto(`${REAL}/staff#/patients/all/${PATIENT.id}`);
  await page.getByRole('tab', { name: 'Тэмдэглэл' }).click();
  const notes = page.getByTestId('patient-notes');
  await notes.getByRole('button', { name: 'Тэмдэглэл үлдээх' }).click();
  await expect(notes.getByRole('alert').or(notes.locator('.note-bad'))).toContainText('Ажилтан');
  await notes.getByLabel('Хэнд').selectOption({ label: `${DOCTOR.name} (Эмч)` });
  await notes.getByLabel('Тэмдэглэл').fill('Дараагийн үзлэгт рентген зураг дахин авна уу.');
  await notes.getByRole('button', { name: 'Тэмдэглэл үлдээх' }).click();
  const note = notes.getByTestId('patient-note').first();
  await expect(note).toContainText(DOCTOR.name);
  await expect(note).toContainText('уншаагүй');
  await shotStaff(page, 'patient-notes');
  // Only the expected refusal: sending without an addressee.
  expect(errors).toEqual([
    `400 /api/patients/${PATIENT.id}/notes`,
    'Failed to load resource: the server responded with a status of 400 (Bad Request)',
  ]);

  const doctor = await openDoctorApp(browser);
  await expect(doctor.page.getByTestId('doctor-clock')).toBeVisible();
  const inbox = doctor.page.getByTestId('doctor-inbox');
  const item = inbox.getByTestId('inbox-note').filter({ hasText: 'рентген' }).first();
  await expect(item).toContainText(PATIENT.name);
  await item.getByRole('button', { name: 'Уншсан' }).click();
  await expect(item).toContainText('уншсан');
  if (process.env.SCREENSHOTS) {
    await doctor.page.screenshot({ path: 'docs/screenshots/3a/doctor-today-390.jpg', fullPage: true, quality: 70 });
  }
  expect(doctor.errors).toEqual([]);
});

test('эмч чөлөө хүснэ, админ зөвшөөрнө, тэр өдөр эмчийн хуваарьт "Амралт" болно', async ({ browser }) => {
  const doctor = await openDoctorApp(browser);
  const page = doctor.page;
  await page.getByRole('navigation', { name: 'Цэс' }).getByRole('button', { name: 'Хуваарь' }).click();
  const form = page.getByTestId('request-form');
  await form.getByLabel('Өдөр').fill(leaveDay);
  await form.getByLabel('Шалтгаан').fill('Гэр бүлийн ажил');
  await form.getByRole('button', { name: 'Хүсэлт илгээх' }).click();
  await expect(page.getByTestId('my-request').first()).toContainText('Хүлээгдэж буй');
  // The same day twice is refused.
  await form.getByLabel('Өдөр').fill(leaveDay);
  await form.getByLabel('Шалтгаан').fill('Дахин');
  await form.getByRole('button', { name: 'Хүсэлт илгээх' }).click();
  await expect(form.locator('.note-bad')).toBeVisible();
  await shotDoctor(page, 'doctor-schedule');

  const reception = await (
    await browser.newContext()
  ).request.get(`${REAL}/api/staff-requests`, {
    headers: as(EMAILS.reception),
  });
  expect(reception.status()).toBe(403);

  const admin = await (await browser.newContext()).newPage();
  const adminErrors = await openAs(admin, 'admin');
  await profileTab(admin, 'Хүсэлт, ирц');
  const request = admin
    .getByTestId('staff-request')
    .filter({ hasText: DOCTOR.name })
    .filter({ hasText: 'Хүлээгдэж буй' });
  await request.getByRole('button', { name: 'Зөвшөөрөх' }).click();
  await expect(admin.getByTestId('staff-request').filter({ hasText: DOCTOR.name }).first()).toContainText('Зөвшөөрсөн');
  expect(adminErrors).toEqual([]);

  await page.reload();
  await page.getByRole('navigation', { name: 'Цэс' }).getByRole('button', { name: 'Хуваарь' }).click();
  const day = page.getByTestId('schedule-day').filter({ hasText: leaveDay.slice(5).replace('-', '.') });
  await expect(day).toHaveAttribute('data-off', '1');
  await expect(day).toContainText('Амралт');
  // Only the expected refusal: the same day twice.
  expect(doctor.errors).toEqual([
    '409 /api/staff-requests',
    'Failed to load resource: the server responded with a status of 409 (Conflict)',
  ]);
});

test('шинэ ресепшн анх нэвтрэхэд ажлын цагаа оруулна; хуваарьт «ажиллана», бусад өдөр «Амралт»', async ({
  browser,
}) => {
  const email = 'e2e.reception.hours@example.com';
  await sql(
    `insert into public.staff (id, email, full_name, role, branch_id)
     values ('30000000-0000-4000-8000-0000000002a1', $1, 'Туршилт Ресепшн Цаг', 'reception', '10000000-0000-4000-8000-000000000001')
     on conflict (id) do update set work_hours = '{}'::jsonb`,
    [email],
  );
  // Closed at the end: an open page keeps animating the background and slows the other worker.
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = await openWithEmail(page, email, { keepWorkHoursDialog: true });
  const ask = workHoursDialog(page);
  await expect(ask).toBeVisible();
  await expect(ask.getByRole('checkbox', { name: 'Даваа' })).toBeChecked();
  await ask.getByRole('checkbox', { name: 'Баасан' }).uncheck();
  await ask.getByLabel('Даваа дуусах').fill('17:00');
  await shotHours(page, 'first-sign-in');
  await ask.getByRole('button', { name: 'Хадгалаад эхлэх' }).click();
  await expect(ask).toBeHidden();

  await profileTab(page, 'Хуваарь, чөлөө');
  const days = page.getByTestId('schedule-day');
  await expect(days.filter({ hasText: 'ажиллана' }).first()).toBeVisible();
  // Two weeks: Monday–Thursday work (8 days), Friday to Sunday off (6 days).
  await expect(days.filter({ hasText: 'ажиллана' })).toHaveCount(8);
  await expect(days.filter({ hasText: 'Амралт' })).toHaveCount(6);
  await expect(days.filter({ hasText: '09:00–17:00 ажиллана' })).toHaveCount(2);
  await shotHours(page, 'my-schedule');

  // Editable later in the profile; the dialog is not asked again.
  const card = page.getByTestId('work-hours-card');
  await card.getByRole('checkbox', { name: 'Бямба' }).check();
  await card.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(page.getByTestId('toast').filter({ hasText: 'Ажлын цагийг хадгаллаа' }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Үндсэн цэс' })).toBeVisible();
  await expect(ask).toHaveCount(0);
  await profileTab(page, 'Хуваарь, чөлөө');
  await expect(days.filter({ hasText: 'ажиллана' })).toHaveCount(10);
  expect(errors).toEqual([]);
  await context.close();
});

test('ресепшн нэг товчоор ирсэн, явсан бүртгэнэ; админ сарын ирцэд харна', async ({ browser }) => {
  // Round 2: clocking needs the browser location at the clinic (the fake point from global-setup).
  const at = { ...CLINIC_POINT, accuracy: 20 };
  const page = await (await browser.newContext({ geolocation: at, permissions: ['geolocation'] })).newPage();
  const errors = await openAs(page, 'reception');
  const clock = page.getByTestId('clock-card');
  // Signing in at the clinic clocks in automatically (or the shift is already open).
  await expect(clock).toContainText('Ажил дээр');
  await clock.getByRole('button', { name: 'Явлаа' }).click();
  await expect(clock).toContainText('Ирц бүртгээгүй');
  await clock.getByRole('button', { name: 'Ирлээ' }).click();
  await expect(clock).toContainText('Ажил дээр');
  // Twice in a row is refused by the server.
  const again = await page.request.post(`${REAL}/api/clock/in`, { headers: as(EMAILS.reception), data: at });
  expect(again.status()).toBe(409);
  await clock.getByRole('button', { name: 'Явлаа' }).click();
  await expect(clock).toContainText('Ирц бүртгээгүй');
  expect(errors).toEqual([]);

  const admin = await (await browser.newContext()).newPage();
  const adminErrors = await openAs(admin, 'admin');
  await profileTab(admin, 'Хүсэлт, ирц');
  await expect(admin.getByTestId('timesheet')).toContainText('Демо Ресепшн Номин');
  expect(adminErrors).toEqual([]);
});

test('аудит: хэн, үйлдэл, огноогоор шүүнэ', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await profileTab(page, 'Аудит');
  const filters = page.getByTestId('audit-filters');
  await filters.getByLabel('Үйлдэл').selectOption({ label: 'Мэдэгдэл' });
  const rows = page.getByTestId('audit-row');
  await expect(rows.first()).toContainText('Мэдэгдэл');
  for (const text of await rows.allTextContents()) expect(text).toContain('Мэдэгдэл');
  // Every line says who did it: never a blank name before «·».
  for (const who of await rows.getByTestId('audit-who').allTextContents()) expect(who).not.toMatch(/^\s*·/);
  await filters.getByLabel('Хэн').selectOption({ label: 'Демо Ресепшн Номин' });
  await expect(page.getByText('Бичлэг алга.')).toBeVisible();
  await filters.getByLabel('Үйлдэл').selectOption({ label: 'Ирц' });
  await expect(rows.first()).toContainText(/Ажилдаа ирсэн|Ажлаасаа явсан/);
  await filters.getByLabel('Дуусах өдөр').fill('2020-01-01');
  await expect(page.getByText('Бичлэг алга.')).toBeVisible();
  expect(errors).toEqual([]);
});

async function openDoctorApp(browser: Browser): Promise<{ page: Page; errors: string[] }> {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.addInitScript((e) => localStorage.setItem('dev-auth-email', e), EMAILS.doctor);
  await page.goto(`${REAL}/doctor`);
  await expect(page.getByRole('navigation', { name: 'Цэс' }).getByRole('button', { name: 'Өнөөдөр' })).toBeVisible();
  return { page, errors };
}

async function shotStaff(page: Page, name: string): Promise<void> {
  if (process.env.SCREENSHOTS) await page.screenshot({ path: `docs/screenshots/3a/${name}-1440.jpg`, quality: 70 });
}
async function shotHours(page: Page, name: string): Promise<void> {
  if (!process.env.SCREENSHOTS) return;
  await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: `docs/screenshots/r2/hours-${name}-1440.jpg`, quality: 70 });
}
async function shotDoctor(page: Page, name: string): Promise<void> {
  if (process.env.SCREENSHOTS) await page.screenshot({ path: `docs/screenshots/3a/${name}-390.jpg`, quality: 70 });
}

const MODES = [
  { width: 1440, height: 900, scheme: 'light' },
  { width: 1440, height: 900, scheme: 'dark' },
  { width: 390, height: 844, scheme: 'light' },
  { width: 390, height: 844, scheme: 'dark' },
] as const;

for (const mode of MODES) {
  test(`${mode.width}px, ${mode.scheme === 'dark' ? 'харанхуй' : 'цайвар'}: багийн шинэ дэлгэцүүд алдаагүй`, async ({
    browser,
  }) => {
    // Many screens in one test: CI machines are slower than the 30 s default allows.
    test.slow();
    const context = await browser.newContext({
      viewport: { width: mode.width, height: mode.height },
      colorScheme: mode.scheme,
    });
    const page = await context.newPage();
    const errors = await openAs(page, 'admin');
    const screens: [string, () => Promise<void>][] = [
      ['home-admin', async () => void (await expect(page.getByTestId('announcements-card')).toBeVisible())],
      ['requests', () => profileTab(page, 'Хүсэлт, ирц')],
      ['schedule', () => profileTab(page, 'Хуваарь, чөлөө')],
      ['audit', () => profileTab(page, 'Аудит')],
    ];
    for (const [name, open] of screens) {
      await open();
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${name}: хэвтээ гүйлгэх`).toBeLessThanOrEqual(0);
      if (process.env.SCREENSHOTS) {
        await page.screenshot({
          path: `docs/screenshots/3a/${name}-${mode.width}-${mode.scheme}.jpg`,
          fullPage: true,
          quality: 70,
        });
      }
    }
    expect(errors).toEqual([]);
    await context.close();
  });
}
