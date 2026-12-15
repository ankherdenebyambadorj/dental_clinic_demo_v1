import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { openAs, PNG, rail, toast } from './support/staff';

// Step 2C doctor tools on the real server and a local database, all fake data.
test.describe.configure({ mode: 'serial' });

const REAL = 'http://localhost:5175';
const BRANCH = '10000000-0000-4000-8000-000000000001';
const ROOM = '20000000-0000-4000-8000-0000000002c1';
const FILLING = '40000000-0000-4000-8000-000000000002';
const DOCTOR = { id: '30000000-0000-4000-8000-0000000002c1', email: 'e2e.doctor2c@example.com', name: 'Туршилт Эмч Хулан' };
const OTHER = { id: '30000000-0000-4000-8000-0000000002c2', email: 'e2e.doctor2c-b@example.com', name: 'Туршилт Эмч Ану' };
const PATIENT = { id: '60000000-0000-4000-8000-0000000002c1', name: 'Туршилт Дараагийн' };
const SHOT_PATIENT = { id: '60000000-0000-4000-8000-0000000002c2', name: 'Туршилт Зурагт' };
const LAST_NOTE = 'Сувгийн эмчилгээ эхэлсэн, эм тавьсан';
const NEXT_NOTE = 'Дараагийн удаа 36-р шүдийг ломбодоно';

/** The next Monday-to-Friday after today, clinic-local "YYYY-MM-DD" (the branch is open then). */
function nextWeekday(): string {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ulaanbaatar' });
  for (let n = 1; ; n += 1) {
    const day = fmt.format(new Date(Date.now() + n * 86_400_000));
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    if (weekday >= 1 && weekday <= 5) return day;
  }
}
const DAY = nextWeekday();
const at = (hhmm: string) => `${DAY}T${hhmm}:00+08:00`;

/**
 * Two own doctors and an own room (no other test books them). The patient had a finished visit
 * yesterday, has an open plan (tooth 36, 80,000₮) and a treated tooth 11. Today: the next patient
 * in an hour. On the next weekday: 11:00 (to transfer) and, for the screenshots, a second patient
 * at 14:00 with a pending transfer and a free-gap offer from the other doctor.
 */
test.beforeAll(async () => {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    for (const d of [DOCTOR, OTHER]) {
      await client.query(
        `insert into public.staff (id, email, full_name, role, branch_id) values ($1, $2, $3, 'doctor', $4)
         on conflict (id) do nothing`,
        [d.id, d.email, d.name, BRANCH],
      );
    }
    await client.query(
      `insert into public.rooms (id, branch_id, name) values ($1, $2, 'Е2Е 2C өрөө') on conflict (id) do nothing`,
      [ROOM, BRANCH],
    );
    for (const [p, phone] of [
      [PATIENT, '99002201'],
      [SHOT_PATIENT, '99002202'],
    ] as const) {
      await client.query(
        `insert into public.patients (id, full_name, phone) values ($1, $2, $3) on conflict (id) do nothing`,
        [p.id, p.name, phone],
      );
    }
    const appt = async (id: string, patient: string, start: string, status: string) =>
      client.query(
        `insert into public.appointments
           (id, branch_id, room_id, doctor_id, patient_id, service_id, starts_at, ends_at, status, source)
         values ($1, $2, $3, $4, $5, $6, ${start}, ${start} + interval '30 minutes', $7, 'staff')
         on conflict (id) do nothing`,
        [id, BRANCH, ROOM, DOCTOR.id, patient, FILLING, status],
      );
    await appt('75000000-0000-4000-8000-000000000001', PATIENT.id, `now() - interval '1 day'`, 'done');
    await appt('75000000-0000-4000-8000-000000000002', PATIENT.id, `date_trunc('minute', now()) + interval '60 minutes'`, 'confirmed');
    await appt('75000000-0000-4000-8000-000000000003', PATIENT.id, `'${at('11:00')}'::timestamptz`, 'confirmed');
    await appt('75000000-0000-4000-8000-000000000004', SHOT_PATIENT.id, `'${at('14:00')}'::timestamptz`, 'confirmed');
    await client.query(
      `insert into public.visits (id, appointment_id, patient_id, doctor_id, status, internal_note, started_at, finished_at)
       values ('76000000-0000-4000-8000-000000000001', '75000000-0000-4000-8000-000000000001', $1, $2, 'done', $3,
               now() - interval '1 day', now() - interval '1 day' + interval '30 minutes')
       on conflict (id) do nothing`,
      [PATIENT.id, DOCTOR.id, LAST_NOTE],
    );
    await client.query(
      `insert into public.treatment_plans (id, patient_id, doctor_id, title, status)
       values ('77000000-0000-4000-8000-000000000001', $1, $2, 'Туршилт шүдний эмчилгээ', 'active') on conflict (id) do nothing`,
      [PATIENT.id, DOCTOR.id],
    );
    await client.query(
      `insert into public.treatment_steps (id, plan_id, service_id, tooth, seq, price, note) values
         ('78000000-0000-4000-8000-000000000001', '77000000-0000-4000-8000-000000000001', $1, 36, 1, 80000, 'Ломбо'),
         ('78000000-0000-4000-8000-000000000002', '77000000-0000-4000-8000-000000000001', $1, 37, 2, 60000, '')
       on conflict (id) do nothing`,
      [FILLING],
    );
    await client.query(
      `insert into public.tooth_records (id, patient_id, tooth, condition, created_by)
       values ('79000000-0000-4000-8000-000000000001', $1, 11, 'Ломбо', $2) on conflict (id) do nothing`,
      [PATIENT.id, DOCTOR.id],
    );
    await client.query(
      `insert into public.free_gap_offers (id, doctor_id, starts_at, ends_at)
       values ('7a000000-0000-4000-8000-000000000001', $1, $2, $3) on conflict (id) do nothing`,
      [OTHER.id, at('15:00'), at('16:00')],
    );
    await client.query(
      `insert into public.transfer_requests (id, appointment_id, from_doctor_id, to_doctor_id, reason)
       values ('7b000000-0000-4000-8000-000000000001', '75000000-0000-4000-8000-000000000004', $1, $2,
               'Туршилт: гажиг заслын эмч үзэх') on conflict (id) do nothing`,
      [DOCTOR.id, OTHER.id],
    );
  } finally {
    await client.end();
  }
});

/** Signs in to /doctor with the development token and collects errors. */
async function openDoctorApp(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.addInitScript((e) => localStorage.setItem('dev-auth-email', e), DOCTOR.email);
  await page.goto(`${REAL}/doctor`);
  await expect(menu(page).getByRole('button', { name: 'Өнөөдөр' })).toBeVisible();
  return errors;
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Цэс' });

async function openRecord(page: Page): Promise<void> {
  await menu(page).getByRole('button', { name: 'Өвчтөн' }).click();
  await page.getByRole('searchbox', { name: 'Өвчтөн хайх' }).fill('Дараагийн');
  await page.getByTestId('patient-list').getByRole('button', { name: new RegExp(PATIENT.name) }).click();
  await expect(page.getByTestId('patient-record')).toBeVisible();
}

/** Opens the schedule on DAY (moving to the next week when needed). */
async function openDay(page: Page): Promise<void> {
  await menu(page).getByRole('button', { name: 'Хуваарь' }).click();
  const tab = page.getByRole('tab', { name: DAY.replaceAll('-', '.') });
  // Decide only once the week strip is drawn: checking earlier would skip a day of this week.
  await expect(page.getByRole('tablist', { name: '7 хоног' }).getByRole('tab').first()).toBeVisible();
  if (!(await tab.isVisible())) await page.getByRole('button', { name: 'Дараагийн 7 хоног' }).click();
  await tab.click();
  await expect(page.getByTestId('day-view')).toBeVisible();
}

test('эмч: дараагийн өвчтөний сүүлийн тэмдэглэл, дараагийн алхам, дараагийн эмчид тэмдэглэл', async ({ page }) => {
  const errors = await openDoctorApp(page);
  const next = page.getByTestId('next-patient');
  await expect(next).toContainText(PATIENT.name);
  await expect(next.getByTestId('patient-summary')).toContainText(LAST_NOTE);
  await expect(next.getByTestId('patient-summary')).toContainText('36-р шүд');
  await expect(next.getByTestId('patient-summary')).toContainText('ойролцоогоор 80,000₮');

  await openRecord(page);
  await page.getByRole('button', { name: 'Дараагийн эмчид тэмдэглэл' }).click();
  await page.getByRole('textbox', { name: 'Дараагийн эмчид' }).fill(NEXT_NOTE);
  await page.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(page.getByTestId('next-doctor-note')).toContainText(NEXT_NOTE);
  await expect(page.getByTestId('next-doctor-note')).toContainText(DOCTOR.name);

  // Tooth chart: 11 treated (accent), 36 and 37 still to treat (warning), with a legend.
  await expect(page.getByRole('button', { name: '11-р шүд' })).toHaveClass(/bg-accent/);
  await expect(page.getByRole('button', { name: '36-р шүд' })).toHaveClass(/bg-warn-bg/);
  await expect(page.getByTestId('tooth-legend')).toContainText('Эмчилсэн');
  await expect(page.getByTestId('tooth-legend')).toContainText('Эмчлэх');

  // Plan: approximate prices, total and what is left, and a PDF for the patient.
  await page.getByRole('tab', { name: 'Төлөвлөгөө' }).click();
  await expect(page.getByTestId('plan-totals')).toHaveText('Нийт ойролцоогоор 140,000₮ · үлдсэн 140,000₮');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Өвчтөнд PDF' }).click();
  expect((await download).suggestedFilename()).toBe('emchilgeenii-tolovlogoo.pdf');

  expect(errors).toEqual([]);
});

test('эмч: өмнө, дараах зургийг тэмдэглэж зэрэгцүүлж харна', async ({ page }) => {
  const errors = await openDoctorApp(page);
  await openRecord(page);
  await page.getByRole('tab', { name: 'Зураг' }).click();
  for (const name of ['umnu.png', 'daraa.png']) {
    await page.getByLabel('Файл сонгох').setInputFiles({ name, mimeType: 'image/png', buffer: PNG });
    await expect(page.getByTestId('file-list')).toContainText(name);
  }
  const row = (name: string) => page.getByTestId('file-list').getByRole('listitem').filter({ hasText: name });
  await expect(page.getByRole('button', { name: 'Өмнө / дараа харьцуулах' })).toHaveCount(0);
  await row('umnu.png').getByRole('combobox', { name: 'Өмнө эсвэл дараа' }).selectOption('before');
  await expect(row('umnu.png').getByRole('combobox')).toHaveValue('before');
  await row('daraa.png').getByRole('combobox', { name: 'Өмнө эсвэл дараа' }).selectOption('after');
  await expect(row('daraa.png').getByRole('combobox')).toHaveValue('after');
  await page.getByRole('button', { name: 'Өмнө / дараа харьцуулах' }).click();
  await expect(page.getByTestId('before-after').getByRole('img')).toHaveCount(2);
  await expect(page.getByTestId('before-after')).toContainText('Өмнө');
  await expect(page.getByTestId('before-after')).toContainText('Дараа');

  expect(errors).toEqual([]);
});

test('эмч сул цагаа мэдэгдэж, шилжүүлэх хүсэлт илгээнэ; ресепшн зөвшөөрнө', async ({ page, browser }) => {
  const errors = await openDoctorApp(page);
  await openDay(page);
  const gap = page.getByTestId('free-gap').first();
  await gap.getByRole('button', { name: 'Өвчтөн авч болно' }).click();
  await expect(gap.getByRole('status')).toHaveText('Ресепшнд мэдэгдлээ');

  const row = page.getByTestId('day-view').getByRole('listitem').filter({ hasText: '11:00' });
  await row.getByRole('button', { name: 'Өөр эмчид шилжүүлэх' }).click();
  const sheet = page.getByRole('dialog', { name: 'Өөр эмчид шилжүүлэх' });
  await sheet.getByRole('combobox', { name: 'Эмч' }).selectOption({ label: OTHER.name });
  await sheet.getByRole('textbox', { name: 'Шалтгаан' }).fill('Туршилт: мэс заслын эмч үзэх');
  await sheet.getByRole('button', { name: 'Хүсэлт илгээх' }).click();
  await expect(sheet.getByRole('status')).toContainText('Хүсэлт ресепшнд очлоо');
  await sheet.getByRole('status').getByRole('button', { name: 'Хаах' }).click();
  expect(errors).toEqual([]);

  const reception = await browser.newPage();
  const receptionErrors = await openAs(reception, 'reception');
  const gaps = reception.getByTestId('free-gaps');
  await expect(gaps).toContainText(DOCTOR.name);
  await gaps.getByRole('listitem').filter({ hasText: DOCTOR.name }).getByRole('button', { name: 'Ойлголоо' }).click();
  await expect(gaps.getByRole('listitem').filter({ hasText: DOCTOR.name })).toHaveCount(0);

  const transfer = reception.getByTestId('transfer-requests').getByRole('listitem').filter({ hasText: PATIENT.name });
  await expect(transfer).toContainText(`${DOCTOR.name} → ${OTHER.name}`);
  await transfer.getByRole('button', { name: 'Зөвшөөрөх' }).click();
  await toast(reception, 'Шилжүүллээ');
  await expect(transfer).toHaveCount(0);
  expect(receptionErrors).toEqual([]);
  await reception.close();
});

test('ресепшн өвчтөний картанд товч мэдээлэл, дараагийн эмчийн тэмдэглэлийг харна', async ({ page }) => {
  const errors = await openAs(page, 'reception');
  await rail(page).getByRole('button', { name: 'Өвчтөн' }).click();
  await page.getByRole('tab', { name: 'Бүгд' }).click();
  await page.getByTestId('patient-row').filter({ hasText: PATIENT.name }).click();
  const card = page.getByTestId('patient-summary-card');
  await expect(card.getByTestId('next-doctor-note')).toContainText(NEXT_NOTE);
  await expect(card).toContainText(LAST_NOTE);
  // Reception reads the note but does not write it.
  await expect(card.getByRole('button', { name: 'Дараагийн эмчид' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Зураг, баримт' }).click();
  await page.getByRole('button', { name: 'Өмнө / дараа' }).click();
  await expect(page.getByTestId('before-after').getByRole('img')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('эмчийн мэргэшил, туршлага вэбсайтын эмчийн картанд автоматаар гарна', async ({ page }) => {
  const errors = await openDoctorApp(page);
  await menu(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('textbox', { name: 'Мэргэшил' }).fill('Хүүхдийн шүдний эмч');
  await page.getByRole('textbox', { name: 'Туршлага (жил)' }).fill('7');
  await page.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(page.getByRole('status')).toHaveText('Хадгаллаа');
  expect(errors).toEqual([]);

  await page.goto(`${REAL}/dentists`);
  const card = page.getByTestId('site-doctor').filter({ hasText: DOCTOR.name });
  await expect(card.getByTestId('doctor-qualifications')).toHaveText('Хүүхдийн шүдний эмч');
  await expect(card).toContainText('7 жилийн туршлагатай');
});

const MODES = [
  { width: 1440, height: 900, scheme: 'light' },
  { width: 1440, height: 900, scheme: 'dark' },
  { width: 390, height: 844, scheme: 'light' },
  { width: 390, height: 844, scheme: 'dark' },
] as const;
type Mode = (typeof MODES)[number];

async function shot(page: Page, name: string, mode: Mode): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${name}: хэвтээ гүйлгэх`).toBeLessThanOrEqual(0);
  if (process.env.SCREENSHOTS) {
    await page.screenshot({ path: `docs/screenshots/2c/${name}-${mode.width}-${mode.scheme}.jpg`, fullPage: true, quality: 70 });
  }
}

for (const mode of MODES) {
  test(`${mode.width}px, ${mode.scheme === 'dark' ? 'харанхуй' : 'цайвар'}: эмчийн шинэ дэлгэц алдаагүй`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: mode.width, height: mode.height },
      colorScheme: mode.scheme,
    });
    const page = await context.newPage();
    const errors = await openDoctorApp(page);
    await expect(page.getByTestId('patient-summary')).toBeVisible();
    await shot(page, 'doctor-today', mode);
    await openDay(page);
    await shot(page, 'doctor-schedule', mode);
    await page.getByTestId('day-view').getByRole('button', { name: 'Өөр эмчид шилжүүлэх' }).first().click();
    await expect(page.getByRole('dialog', { name: 'Өөр эмчид шилжүүлэх' })).toBeVisible();
    await shot(page, 'doctor-transfer', mode);
    await page.getByRole('dialog').getByRole('button', { name: 'Хаах', exact: true }).click();
    await openRecord(page);
    await expect(page.getByTestId('next-doctor-note')).toBeVisible();
    await shot(page, 'doctor-record', mode);
    await page.getByRole('tab', { name: 'Төлөвлөгөө' }).click();
    await expect(page.getByTestId('plan-totals')).toBeVisible();
    await shot(page, 'doctor-plan', mode);
    await page.getByRole('tab', { name: 'Зураг' }).click();
    await page.getByRole('button', { name: 'Өмнө / дараа харьцуулах' }).click();
    await expect(page.getByTestId('before-after').getByRole('img')).toHaveCount(2);
    await shot(page, 'doctor-before-after', mode);
    await page.getByRole('dialog').getByRole('button', { name: 'Хаах', exact: true }).click();
    await menu(page).getByRole('button', { name: 'Профайл' }).click();
    await shot(page, 'doctor-profile', mode);
    expect(errors).toEqual([]);

    const staff = await context.newPage();
    const staffErrors = await openAs(staff, 'reception');
    await expect(staff.getByTestId('transfer-requests')).toBeVisible();
    await expect(staff.getByTestId('free-gaps')).toBeVisible();
    await shot(staff, 'reception-home', mode);
    await rail(staff).getByRole('button', { name: 'Өвчтөн' }).click();
    await staff.getByRole('tab', { name: 'Бүгд' }).click();
    await staff.getByTestId('patient-row').filter({ hasText: PATIENT.name }).click();
    await expect(staff.getByTestId('patient-summary-card')).toBeVisible();
    await shot(staff, 'reception-record', mode);
    await staff.goto(`${REAL}/dentists`);
    await expect(staff.getByTestId('doctor-qualifications').first()).toBeVisible();
    await shot(staff, 'site-doctors', mode);
    expect(staffErrors).toEqual([]);
    await context.close();
  });
}
