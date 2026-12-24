import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { EMAILS, openAs, rail } from './support/staff';

/**
 * Round 5: «Захиалга» shows each doctor's working hours, days off and leave, by day, week or month.
 * Admin and reception pick any doctor; a doctor sees only themselves. Real server, fake data.
 */
const REAL = 'http://localhost:5175';
const DOCTOR = { id: '30000000-0000-4000-8000-000000000001', name: 'Демо Эмч Болд' };
const OTHER_DOCTOR = '30000000-0000-4000-8000-000000000002';
/** The days off and the pending request go on the second doctor: other specs look for the first one's requests. */
const MARKED = { id: OTHER_DOCTOR, name: 'Демо Эмч Сарнай' };
const LIVE = { timeout: 10_000 };

const ubDay = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Ulaanbaatar' });
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

/** Days from today to the first given weekday at least `n` days ahead. */
function offsetTo(dow: number, n: number): number {
  for (let i = n; ; i += 1) if (weekday(ubDay(i)) === dow) return i;
}
/** Weeks (Monday to Sunday) between this week and the week `offset` days ahead. */
const weeksAhead = (offset: number) => Math.floor((((weekday(ubDay(0)) + 6) % 7) + offset) / 7);
const monthsAhead = (day: string) => {
  const today = ubDay(0);
  return (
    (Number(day.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(day.slice(5, 7)) - Number(today.slice(5, 7))
  );
};

// A Thursday far enough ahead that no other test books there: leave on Thursday, a pending leave
// request on Friday, short hours (10–14) on Tuesday.
const THU = offsetTo(4, 40);
const LEAVE_DAY = ubDay(THU);
const PENDING_DAY = ubDay(THU + 1);
const SHORT_DAY = ubDay(THU - 2);

async function sql(text: string, values: unknown[] = []) {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query(text, values);
  } finally {
    await client.end();
  }
}

test.beforeAll(async () => {
  const day = `insert into public.doctor_schedules (doctor_id, work_date, is_day_off, start_time, end_time, note)
    values ($1, $2, $3, $4, $5, $6)
    on conflict (doctor_id, work_date) do update set is_day_off = excluded.is_day_off,
      start_time = excluded.start_time, end_time = excluded.end_time, note = excluded.note`;
  await sql(day, [MARKED.id, LEAVE_DAY, true, null, null, 'Чөлөө']);
  await sql(day, [MARKED.id, SHORT_DAY, false, '10:00', '14:00', '']);
  await sql('delete from public.staff_requests where staff_id = $1 and work_date = $2', [MARKED.id, PENDING_DAY]);
  await sql(
    `insert into public.staff_requests (staff_id, kind, work_date, reason) values ($1, 'leave', $2, 'Хуваарийн шалгалт')`,
    [MARKED.id, PENDING_DAY],
  );
});

async function openBooking(page: Page, role: keyof typeof EMAILS): Promise<string[]> {
  const errors = await openAs(page, role);
  await rail(page).getByRole('button', { name: 'Захиалга' }).click();
  await expect(page.getByTestId('day-grid')).toBeVisible();
  return errors;
}

const bookingTab = (page: Page, name: string) =>
  page
    .getByRole('tablist', { name: /Захиалга/ })
    .getByRole('tab', { name, exact: true })
    .click();

test('админ: эмч сонгоод сар, өдөр, 7 хоногоор ажлын цаг, чөлөө, амралтыг харна', async ({ page }) => {
  const errors = await openBooking(page, 'admin');
  await page.getByLabel('Эмч сонгох').selectOption(MARKED.id);
  await bookingTab(page, 'Сар');
  for (let i = 0; i < monthsAhead(LEAVE_DAY); i += 1) await page.getByTitle('Дараагийн сар').click();
  const cells = page.getByTestId('month-day');
  expect((await cells.count()) % 7).toBe(0);
  const cell = (day: string) => page.getByRole('button', { name: `${day.replaceAll('-', '.')} өдрийг нээх` });
  await expect(cell(LEAVE_DAY)).toContainText('Чөлөөтэй');
  await expect(page.getByTestId('month-day').filter({ has: cell(LEAVE_DAY) })).toHaveAttribute('data-off', 'leave');
  await expect(cell(PENDING_DAY)).toContainText('Чөлөө?');
  await expect(cell(SHORT_DAY)).toContainText('10:00–14:00');
  // Every Sunday is a day off.
  await expect(cells.nth(6)).toHaveAttribute('data-off', /dayOff|holiday/);

  // A day opens the day view for the chosen doctor only.
  await cell(SHORT_DAY).click();
  await expect(page.getByRole('tab', { name: 'Өдрийн хуваарь' })).toHaveAttribute('aria-selected', 'true');
  const columns = page.getByTestId('day-column');
  await expect(columns).toHaveCount(1);
  await expect(columns.getByTestId('column-hours')).toHaveText('10:00–14:00');
  // 08–10 and 14–20 are greyed out.
  await expect(columns.getByTestId('off-hours')).toHaveCount(2);

  await bookingTab(page, '7 хоног');
  await expect(columns).toHaveCount(7);
  await expect(columns.nth(3)).toHaveAttribute('data-off', 'leave');
  await expect(columns.nth(4)).toContainText('Чөлөө: Хүлээгдэж буй');
  await expect(columns.nth(6)).toHaveAttribute('data-off', /dayOff|holiday/);
  await expect(columns.nth(6).getByTestId('off-hours')).toContainText(/Амралтын өдөр|баяр/i);
  expect(errors).toEqual([]);
});

test('админ: өдрийн хуваарьт бүх эмч өөрийн ажлын цагтай багана болж харагдана', async ({ page }) => {
  const errors = await openBooking(page, 'admin');
  const picker = page.getByLabel('Эмч сонгох');
  await expect(picker).toHaveValue('');
  const doctors = (await picker.locator('option').count()) - 1;
  expect(doctors).toBeGreaterThanOrEqual(2);
  const columns = page.getByTestId('day-column');
  await expect(columns).toHaveCount(doctors);
  for (const hours of await columns.getByTestId('column-hours').allTextContents()) expect(hours).not.toBe('');
  expect(errors).toEqual([]);
});

test('ресепшн: бүх эмчийн хуваарийг сонгож, 7 хоногоор харна', async ({ page }) => {
  const errors = await openBooking(page, 'reception');
  const picker = page.getByLabel('Эмч сонгох');
  await expect(picker.locator('option', { hasText: DOCTOR.name })).toHaveCount(1);
  await bookingTab(page, '7 хоног');
  // Week is one doctor's: «Бүх эмч» is not offered there.
  await expect(picker.locator('option', { hasText: 'Бүх эмч' })).toHaveCount(0);
  await picker.selectOption(OTHER_DOCTOR);
  await expect(page.getByTestId('day-column')).toHaveCount(7);
  expect(errors).toEqual([]);
});

test('эмч: зөвхөн өөрийн хуваарийг харна; өөр эмчийнхийг сервер татгалзана', async ({ page }) => {
  const errors = await openBooking(page, 'doctor');
  await expect(page.getByLabel('Эмч сонгох')).toHaveCount(0);
  await expect(page.getByTestId('day-column')).toHaveCount(1);
  await expect(page.getByTestId('day-column')).toContainText(DOCTOR.name);
  await bookingTab(page, '7 хоног');
  await expect(page.getByTestId('day-column')).toHaveCount(7);
  await bookingTab(page, 'Сар');
  expect((await page.getByTestId('month-day').count()) % 7).toBe(0);
  // On a phone every badge stays inside its day card.
  await page.setViewportSize({ width: 390, height: 844 });
  const spilled = await page.getByTestId('month-day').evaluateAll((cells) =>
    cells.flatMap((cell) => {
      const c = cell.getBoundingClientRect();
      return Array.from(cell.querySelectorAll<HTMLElement>('.pill'))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          const outside = r.left < c.left - 0.5 || r.right > c.right + 0.5;
          return r.width > 0 && (outside || el.scrollWidth > el.clientWidth + 1);
        })
        .map((el) => el.textContent ?? '');
    }),
  );
  expect(spilled).toEqual([]);

  const auth = { Authorization: `Bearer dev:${EMAILS.doctor}` };
  const own = await page.request.get(`${REAL}/api/appointments/calendar?from=${ubDay(0)}&days=7`, { headers: auth });
  expect(own.status()).toBe(200);
  expect((await own.json()).doctors.map((d: { id: string }) => d.id)).toEqual([DOCTOR.id]);
  const other = await page.request.get(
    `${REAL}/api/appointments/calendar?from=${ubDay(0)}&days=7&doctorId=${OTHER_DOCTOR}`,
    { headers: auth },
  );
  expect(other.status()).toBe(403);
  expect(errors).toEqual([]);
});

test('7 хоногийн хуваарь: шинэ захиалга дахин ачаалахгүйгээр гарна', async ({ page }) => {
  const errors = await openBooking(page, 'admin');
  await page.getByLabel('Эмч сонгох').selectOption(DOCTOR.id);
  await bookingTab(page, '7 хоног');
  const offset = offsetTo(3, 14);
  const day = ubDay(offset);
  for (let i = 0; i < weeksAhead(offset); i += 1) await page.getByTitle('Дараагийн 7 хоног').click();
  await expect(page.getByTestId('day-column').nth(2)).toContainText(day.slice(5).replace('-', '.'));
  await page.evaluate(() => ((window as unknown as { __mark: number }).__mark = 1));

  const options = await (await page.request.get(`${REAL}/api/public/booking-options`)).json();
  const branchId = (options.doctors as { id: string; branchId: string }[]).find((d) => d.id === DOCTOR.id)!.branchId;
  const serviceId = options.services[0].id as string;
  const slots = await (
    await page.request.get(
      `${REAL}/api/public/free-slots?branchId=${branchId}&serviceId=${serviceId}&doctorId=${DOCTOR.id}&date=${day}`,
    )
  ).json();
  const free = slots.slots as { startsAt: string }[];
  const name = `Хуваарь Шууд ${String(Date.now()).slice(-5)}`;
  const booked = await page.request.post(`${REAL}/api/public/bookings`, {
    data: {
      branchId,
      serviceId,
      doctorId: DOCTOR.id,
      startsAt: free[free.length - 1].startsAt,
      fullName: name,
      phone: `8${String(Date.now()).slice(-7)}`,
    },
  });
  expect(booked.status()).toBe(201);
  await expect(page.getByTestId('day-column').nth(2).getByTestId('grid-item').filter({ hasText: name })).toBeVisible(
    LIVE,
  );
  expect(await page.evaluate(() => (window as unknown as { __mark?: number }).__mark)).toBe(1);
  expect(errors).toEqual([]);
});
