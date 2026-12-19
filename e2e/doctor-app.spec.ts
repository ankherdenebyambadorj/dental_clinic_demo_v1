import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { openAs, PNG } from './support/staff';

/**
 * The doctor app (/doctor) on the real server with fake data. This file adds its own doctor,
 * patient and appointments, so it never touches the rows the staff tests click on.
 */
const REAL_SERVER = 'http://localhost:5175';
const DOCTOR_EMAIL = 'e2e.doctor3@example.com';
const DOCTOR = '30000000-0000-4000-8000-0000000000d3';
const PATIENT = '60000000-0000-4000-8000-0000000000d3';
const PATIENT_NAME = 'Демо Эмчийн Өвчтөн';
const BRANCH = '10000000-0000-4000-8000-000000000001';
// Own room, so this file's treatment never takes a room the staff tests use.
const ROOM = '20000000-0000-4000-8000-0000000000d3';
const FILLING = '40000000-0000-4000-8000-000000000002';
const CHECKUP = '40000000-0000-4000-8000-000000000001';

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query(
      `insert into public.staff (id, email, full_name, role, branch_id) values ($1, $2, 'Демо Эмч Гэрэл', 'doctor', $3)
       on conflict (id) do nothing`,
      [DOCTOR, DOCTOR_EMAIL, BRANCH],
    );
    await client.query(
      `insert into public.rooms (id, branch_id, name) values ($1, $2, 'Е2Е эмчийн өрөө') on conflict (id) do nothing`,
      [ROOM, BRANCH],
    );
    await client.query(
      `insert into public.patients (id, full_name, phone, allergy) values ($1, $2, '99000093', 'Пенициллин')
       on conflict (id) do nothing`,
      [PATIENT, PATIENT_NAME],
    );
    // [id suffix, room, service, start minutes from now, length, status]
    const rows: [string, string, string, number, number, string][] = [
      ['1', ROOM, FILLING, -5, 45, 'arrived'],
      ['2', ROOM, CHECKUP, 180, 15, 'confirmed'],
    ];
    for (const [n, room, service, start, length, status] of rows) {
      await client.query(
        `insert into public.appointments
           (id, branch_id, room_id, doctor_id, patient_id, service_id, starts_at, ends_at, status, source)
         values ($1, $2, $3, $4, $5, $6,
                 date_trunc('minute', now()) + make_interval(mins => $7::int),
                 date_trunc('minute', now()) + make_interval(mins => $7::int + $8::int),
                 $9, 'staff')
         on conflict (id) do nothing`,
        [`72000000-0000-4000-8000-00000000000${n}`, BRANCH, room, DOCTOR, PATIENT, service, start, length, status],
      );
    }
  } finally {
    await client.end();
  }
});

/** Signs in with the development token and collects console errors, page errors and failed responses. */
async function openDoctorApp(page: Page, email = DOCTOR_EMAIL): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.addInitScript((e) => localStorage.setItem('dev-auth-email', e), email);
  await page.goto(`${REAL_SERVER}/doctor`);
  return errors;
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Цэс' });

test('эмч: дараагийн өвчтөн харшилтай, үзлэг эхлүүлж тэмдэглэл бичнэ; ресепшн төлбөр авч дуусгана', async ({
  page,
  browser,
}) => {
  const errors = await openDoctorApp(page);
  await expect(menu(page).getByRole('button')).toHaveText(['Өнөөдөр', 'Хуваарь', 'Өвчтөн', 'Профайл']);
  await expect(page.getByTestId('clinic-name')).not.toHaveText('');

  const next = page.getByTestId('next-patient');
  await expect(next).toContainText(PATIENT_NAME);
  await expect(next.getByTestId('allergy')).toContainText('Пенициллин');
  await next.getByRole('button', { name: 'Үзлэг эхлүүлэх' }).click();

  const visit = page.getByRole('dialog', { name: 'Үзлэг' });
  await expect(visit).toBeVisible();
  await visit.getByRole('textbox', { name: /Дотоод тэмдэглэл/ }).fill('36 гүн цоорол, дотоод');
  await visit.getByRole('textbox', { name: /Өвчтөнд өгөх зөвлөгөө/ }).fill('2 цаг юм идэхгүй');
  await visit.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(visit.getByRole('status')).toHaveText('Хадгаллаа');
  // Round 2: reception finishes the treatment and takes the payment; the doctor has no finish button.
  await expect(visit.getByTestId('finish-by-reception')).toBeVisible();
  await expect(visit.getByRole('button', { name: /Дуусгах/ })).toHaveCount(0);
  await visit.getByRole('button', { name: 'Хаах' }).click();

  const reception = await (await browser.newContext()).newPage();
  const receptionErrors = await openAs(reception, 'reception');
  await reception
    .getByTestId('today-item')
    .filter({ hasText: PATIENT_NAME })
    .getByRole('button', { name: 'Дуусгах' })
    .click();
  const finish = reception.getByTestId('finish-dialog');
  await expect(finish).toContainText(/Нэхэмжлэх: [\d,]+₮/);
  await finish.getByRole('button', { name: 'Карт' }).click();
  await finish.getByRole('textbox', { name: 'Авах дүн' }).fill('30000');
  if (process.env.SCREENSHOTS) {
    await reception
      .getByRole('dialog')
      .screenshot({ path: 'docs/screenshots/r2d/finish-dialog-1440.jpg', quality: 80 });
  }
  await finish.getByRole('button', { name: 'Төлбөр авч дуусгах' }).click();
  await expect(reception.getByText(/Эмчилгээ дууслаа\. 30,000₮ төлбөр авлаа, үлдэгдэл [\d,]+₮/)).toBeVisible();
  expect(receptionErrors).toEqual([]);
  await reception.context().close();

  await page.reload();
  await expect(page.getByTestId('today-list')).toContainText('Дууссан');

  // Хуваарь: week strip, day view and free gaps.
  await menu(page).getByRole('button', { name: 'Хуваарь' }).click();
  await expect(page).toHaveURL(/\/doctor\/schedule$/);
  await expect(page.getByRole('tablist', { name: '7 хоног' }).getByRole('tab')).toHaveCount(7);
  await expect(page.getByTestId('day-view')).toContainText(PATIENT_NAME);

  expect(errors).toEqual([]);
});

test('эмч: өөрийн өвчтөнийг хайж, шүдний диаграм, төлөвлөгөө, зураг нэмж өвчтөнд харуулна', async ({ page }) => {
  const errors = await openDoctorApp(page);
  await menu(page).getByRole('button', { name: 'Өвчтөн' }).click();
  await page.getByRole('searchbox', { name: 'Өвчтөн хайх' }).fill('Эмчийн');
  const list = page.getByTestId('patient-list');
  await expect(list.getByRole('button')).toHaveCount(1);
  await list.getByRole('button', { name: new RegExp(PATIENT_NAME) }).click();
  await expect(page.getByTestId('patient-record').getByTestId('allergy')).toContainText('Пенициллин');

  // Tooth chart editor.
  await page.getByRole('button', { name: '36-р шүд' }).click();
  const tooth = page.getByRole('dialog', { name: '36-р шүд' });
  await tooth.getByRole('button', { name: 'Цоорол' }).click();
  await tooth.getByRole('button', { name: 'Нэмэх' }).click();
  await expect(tooth).toHaveCount(0);
  await page.getByRole('button', { name: '36-р шүд' }).click();
  await expect(page.getByTestId('tooth-records')).toContainText('Цоорол');
  await page.getByRole('button', { name: 'Хаах' }).click();

  // Visit notes from the record.
  await page.getByRole('tab', { name: 'Үзлэг' }).click();
  await page
    .getByRole('button', { name: /Дууссан/ })
    .first()
    .click();
  await expect(page.getByRole('textbox', { name: /Өвчтөнд өгөх зөвлөгөө/ })).toHaveValue('2 цаг юм идэхгүй');
  await page.getByRole('button', { name: 'Хаах' }).click();

  // Treatment plan.
  await page.getByRole('tab', { name: 'Төлөвлөгөө' }).click();
  await page.getByRole('textbox', { name: 'Шинэ төлөвлөгөөний нэр' }).fill('Туршилтын төлөвлөгөө');
  await page.getByRole('button', { name: 'Нэмэх' }).click();
  await expect(page.getByTestId('plan')).toContainText('Туршилтын төлөвлөгөө');

  // Photo from a file, hidden until "Өвчтөнд харуулах" is switched on.
  await page.getByRole('tab', { name: 'Зураг' }).click();
  await page.getByLabel('Файл сонгох').setInputFiles({ name: 'xray-36.png', mimeType: 'image/png', buffer: PNG });
  const file = page.getByTestId('file-list').getByRole('listitem').filter({ hasText: 'xray-36.png' });
  const share = file.getByRole('switch', { name: 'Өвчтөнд харуулах' });
  await expect(share).toHaveAttribute('aria-checked', 'false');
  await share.click();
  await expect(share).toHaveAttribute('aria-checked', 'true');

  expect(errors).toEqual([]);
});

test('эмч: профайл, интернэтгүй үед зөвхөн харах', async ({ page, context }) => {
  const errors = await openDoctorApp(page);
  await menu(page).getByRole('button', { name: 'Профайл' }).click();
  await expect(page.getByRole('textbox', { name: 'Нэр' })).toHaveValue('Демо Эмч Гэрэл');
  await expect(page.getByTestId('work-hours')).toContainText('Даваа');
  await page.getByRole('textbox', { name: 'Утас' }).fill('99001193');
  await page.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(page.getByRole('status')).toHaveText('Хадгаллаа');

  await context.setOffline(true);
  await expect(page.getByTestId('offline-banner')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Хадгалах' })).toBeDisabled();
  await menu(page).getByRole('button', { name: 'Өнөөдөр' }).click();
  await expect(page.getByTestId('today-list')).toContainText(PATIENT_NAME);
  await context.setOffline(false);

  expect(errors).toEqual([]);
});

test('эмч биш ажилтан эмчийн апп-ыг ашиглахгүй', async ({ page }) => {
  await openDoctorApp(page, 'demo.reception@example.com');
  await expect(page.getByRole('status')).toHaveText('Эмчийн апп зөвхөн эмчид зориулагдсан. Ажилтны вебийг нээнэ үү.');
  await expect(page.getByRole('navigation', { name: 'Цэс' })).toHaveCount(0);
});

test('суулгах: /doctor manifest эмнэлгийн нэр + " Эмч", богино нэр "Эмч"', async ({ page, request }) => {
  const clinic = await (await request.get(`${REAL_SERVER}/api/public/clinic`)).json();
  const res = await request.get(`${REAL_SERVER}/doctor/manifest.webmanifest`);
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest).toMatchObject({ name: `${clinic.name} Эмч`, short_name: 'Эмч', start_url: '/doctor' });
  expect((await request.get(`${REAL_SERVER}${manifest.icons[0].src}`)).headers()['content-type']).toBe('image/png');

  await openDoctorApp(page);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/doctor/manifest.webmanifest');
});
