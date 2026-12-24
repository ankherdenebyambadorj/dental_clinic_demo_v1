import { expect, test, type Browser, type Page } from '@playwright/test';
import pg from 'pg';
import { CLINIC_POINT, E2E_DATABASE_URL } from './global-setup';
import { EMAILS, openAs, openWithEmail, rail } from './support/staff';

/**
 * Round 5 audit: every feature that passes something from one person to another on /staff and
 * /doctor. Two people are signed in at once; one acts, the other's open screen shows it without a
 * reload. Real server, fake data only.
 */
const REAL = 'http://localhost:5175';
const as = (email: string) => ({ Authorization: `Bearer dev:${email}` });
const DOCTOR = { id: '30000000-0000-4000-8000-000000000001', name: 'Демо Эмч Болд' };
const PATIENT = { id: '60000000-0000-4000-8000-0000000005a1', name: 'Туршилт Шууд', phone: '99005101' };
const INVOICE = '70000000-0000-4000-8000-0000000005a1';
const LIVE = { timeout: 10_000 };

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
  // An unpaid 50,000₮ invoice without a visit (reception's walk-in charge).
  await sql(`insert into public.invoices (id, patient_id, total) values ($1, $2, 50000) on conflict (id) do nothing`, [
    INVOICE,
    PATIENT.id,
  ]);
});

const mark = (page: Page) => page.evaluate(() => ((window as unknown as { liveMark: number }).liveMark = 1));
const notReloaded = async (page: Page) =>
  expect(await page.evaluate(() => (window as unknown as { liveMark?: number }).liveMark)).toBe(1);

async function openDoctorApp(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.addInitScript((e) => localStorage.setItem('dev-auth-email', e), EMAILS.doctor);
  await page.goto(`${REAL}/doctor`);
  await expect(page.getByRole('navigation', { name: 'Цэс' }).getByRole('button', { name: 'Өнөөдөр' })).toBeVisible();
  return page;
}

async function profileTab(page: Page, name: string) {
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tablist', { name: 'Профайл хэсгүүд' }).getByRole('tab', { name }).click();
}

/** The first Wednesday at least n days ahead (the demo doctors work on Wednesdays). */
function wednesdayAfter(n: number): { day: string; offset: number } {
  for (let i = n; ; i += 1) {
    const day = new Date(Date.now() + i * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Ulaanbaatar' });
    if (new Date(`${day}T12:00:00Z`).getUTCDay() === 3) return { day, offset: i };
  }
}

test('урилга: админы жагсаалтад урьсан эмч анх нэвтэрмэгц ажилтан болж харагдана; ирц нь шууд гарна', async ({
  browser,
}) => {
  const admin = await (await browser.newContext()).newPage();
  const errors = await openAs(admin, 'admin');
  await profileTab(admin, 'Эмч нар');
  await mark(admin);
  const stamp = String(Date.now()).slice(-6);
  const email = `live.invite.${stamp}@example.com`;
  const name = `Шууд Урилга ${stamp}`;
  const invited = await admin.request.post(`${REAL}/api/team/invites`, {
    headers: as(EMAILS.admin),
    data: { email, role: 'doctor', fullName: name },
  });
  expect(invited.status()).toBe(201);
  const invites = admin.getByTestId('invites-card');
  await expect(invites).toContainText(email, LIVE);

  // The doctor accepts by signing in with Google (the development sign-in here).
  const doctor = await (await browser.newContext()).newPage();
  await openWithEmail(doctor, email);
  await expect(invites).not.toContainText(email, LIVE);
  await expect(admin.getByTestId('team-row').filter({ hasText: name })).toContainText('Эмч');

  // Attendance: the new doctor clocks in and out; the admin's open timesheet shows it.
  await profileTab(admin, 'Хүсэлт, ирц');
  const sheet = admin.getByTestId('timesheet');
  await expect(sheet).toBeVisible();
  await expect(sheet).not.toContainText(name);
  const at = { ...CLINIC_POINT, accuracy: 20 };
  expect((await doctor.request.post(`${REAL}/api/clock/in`, { headers: as(email), data: at })).ok()).toBe(true);
  await expect(sheet).toContainText(name, LIVE);
  await notReloaded(admin);
  expect(errors).toEqual([]);
});

test('тэмдэглэл: ресепшний хаягласан тэмдэглэл эмчийн нээлттэй /doctor-т шууд ирнэ', async ({ browser }) => {
  const doctor = await openDoctorApp(browser);
  await mark(doctor);
  const body = `Шууд тэмдэглэл ${Date.now()}`;
  const sent = await doctor.request.post(`${REAL}/api/patients/${PATIENT.id}/notes`, {
    headers: as(EMAILS.reception),
    data: { toStaffId: DOCTOR.id, body },
  });
  expect(sent.status()).toBe(201);
  await expect(doctor.getByTestId('doctor-inbox')).toContainText(body, LIVE);
  await notReloaded(doctor);
});

test('онлайн захиалга ба цагийн өөрчлөлт: ресепшний нээлттэй хуваарь болон эмчийн хонхонд шууд гарна', async ({
  browser,
}) => {
  const reception = await (await browser.newContext()).newPage();
  const errors = await openAs(reception, 'reception');
  const doctorStaff = await (await browser.newContext()).newPage();
  const doctorErrors = await openAs(doctorStaff, 'doctor');
  const { day, offset } = wednesdayAfter(21);
  await rail(reception).getByRole('button', { name: 'Захиалга' }).click();
  for (let i = 0; i < offset; i += 1) await reception.getByTitle('Дараагийн өдөр').click();
  const grid = reception.getByTestId('day-grid');
  await expect(grid).toBeVisible();
  await mark(reception);
  await mark(doctorStaff);

  const options = await (await reception.request.get(`${REAL}/api/public/booking-options`)).json();
  // The demo doctor's own branch.
  const branchId = (options.doctors as { id: string; branchId: string }[]).find((d) => d.id === DOCTOR.id)!.branchId;
  const serviceId = options.services[0].id as string;
  const slotRes = await reception.request.get(
    `${REAL}/api/public/free-slots?branchId=${branchId}&serviceId=${serviceId}&doctorId=${DOCTOR.id}&date=${day}`,
  );
  expect(slotRes.status(), await slotRes.text()).toBe(200);
  const slots = await slotRes.json();
  const startsAt = (slots.slots as { startsAt: string }[])[0].startsAt;
  const name = `Онлайн Шууд ${String(Date.now()).slice(-5)}`;
  const booked = await reception.request.post(`${REAL}/api/public/bookings`, {
    data: {
      branchId,
      serviceId,
      doctorId: DOCTOR.id,
      startsAt,
      fullName: name,
      phone: `8${String(Date.now()).slice(-7)}`,
    },
  });
  expect(booked.status()).toBe(201);
  const item = grid.getByTestId('grid-item').filter({ hasText: name });
  await expect(item).toBeVisible(LIVE);
  // The doctor's bell: a new online booking for them.
  await doctorStaff.getByTestId('bell').click();
  await expect(
    doctorStaff.getByRole('dialog', { name: 'Мэдэгдлүүд' }).getByTestId('bell-item').filter({ hasText: name }),
  ).toContainText('Шинэ онлайн захиалга', LIVE);

  // A change made by another person (the admin cancels) shows on reception's open grid.
  const id = (await booked.json()).appointment.id as string;
  const cancelled = await reception.request.post(`${REAL}/api/appointments/${id}/cancel`, {
    headers: as(EMAILS.admin),
    data: { reason: 'Өвчтөн утсаар цуцалсан' },
  });
  expect(cancelled.status()).toBe(200);
  await expect(item).toHaveClass(/line-through/, LIVE);
  await notReloaded(reception);
  await notReloaded(doctorStaff);
  expect(errors).toEqual([]);
  expect(doctorErrors).toEqual([]);
});

test('төлбөр: ресепшний бүртгэсэн төлбөр админы нээлттэй нэхэмжлэхийн жагсаалтад шууд төлөгдөнө', async ({
  browser,
}) => {
  const admin = await (await browser.newContext()).newPage();
  const errors = await openAs(admin, 'admin');
  await rail(admin).getByRole('button', { name: 'Төлбөр' }).click();
  await admin.getByRole('tablist', { name: 'Төлбөр хэсгүүд' }).getByRole('tab', { name: 'Бүгд' }).click();
  const row = admin.getByTestId('invoice-row').filter({ hasText: PATIENT.name });
  await expect(row).toContainText('Үлдэгдэл 50,000₮');
  await mark(admin);
  const paid = await admin.request.post(`${REAL}/api/invoices/${INVOICE}/payments`, {
    headers: as(EMAILS.reception),
    data: { amount: 50000, method: 'cash' },
  });
  expect(paid.status()).toBe(201);
  await expect(row).toContainText('Төлөгдсөн', LIVE);
  await notReloaded(admin);
  expect(errors).toEqual([]);
});
