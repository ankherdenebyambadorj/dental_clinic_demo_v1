import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { openAs, rail, toast } from './support/staff';

// Step 2D patient app tools on the real server and a local database, all fake data.
test.describe.configure({ mode: 'serial' });

const REAL = 'http://localhost:5175';
const BRANCH = '10000000-0000-4000-8000-000000000001';
const ROOM = '20000000-0000-4000-8000-0000000002d1';
const FILLING = '40000000-0000-4000-8000-000000000002';
const DOCTOR = { id: '30000000-0000-4000-8000-0000000002d1', name: 'Туршилт Эмч Должин' };
const PATIENT = { id: '60000000-0000-4000-8000-0000000002d1', name: 'Туршилт Эмээ', phone: '99002301' };
const EMAIL = 'e2e.grandma2d@example.com';
const INVOICE = '7c000000-0000-4000-8000-000000000001';

/** The weekday (Mon-Fri) at least `from` days ahead, clinic-local "YYYY-MM-DD". */
function weekdayFrom(from: number): string {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ulaanbaatar' });
  for (let n = from; ; n += 1) {
    const day = fmt.format(new Date(Date.now() + n * 86_400_000));
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    if (weekday >= 1 && weekday <= 5) return day;
  }
}
const FUTURE = weekdayFrom(3);

/**
 * An own doctor, room and patient (no account yet). The patient had a finished visit a week ago,
 * has an open plan (next step: tooth 46, 120,000₮), an invoice of 200,000₮ and an appointment
 * at 15:00 on a weekday three or more days ahead (to cancel).
 */
test.beforeAll(async () => {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query(
      `insert into public.staff (id, email, full_name, role, branch_id) values ($1, 'e2e.doctor2d@example.com', $2, 'doctor', $3)
       on conflict (id) do nothing`,
      [DOCTOR.id, DOCTOR.name, BRANCH],
    );
    await client.query(
      `insert into public.rooms (id, branch_id, name) values ($1, $2, 'Е2Е 2D өрөө') on conflict (id) do nothing`,
      [ROOM, BRANCH],
    );
    await client.query(
      `insert into public.patients (id, full_name, phone, birth_date) values ($1, $2, $3, '1950-03-08') on conflict (id) do nothing`,
      [PATIENT.id, PATIENT.name, PATIENT.phone],
    );
    const appt = (id: string, start: string, status: string) =>
      client.query(
        `insert into public.appointments
           (id, branch_id, room_id, doctor_id, patient_id, service_id, starts_at, ends_at, status, source)
         values ($1, $2, $3, $4, $5, $6, ${start}, ${start} + interval '30 minutes', $7, 'staff')
         on conflict (id) do nothing`,
        [id, BRANCH, ROOM, DOCTOR.id, PATIENT.id, FILLING, status],
      );
    await appt('7d000000-0000-4000-8000-000000000001', `now() - interval '7 days'`, 'done');
    await appt('7d000000-0000-4000-8000-000000000002', `'${FUTURE}T15:00:00+08:00'::timestamptz`, 'confirmed');
    await client.query(
      `insert into public.visits (id, appointment_id, patient_id, doctor_id, status, started_at, finished_at)
       values ('7e000000-0000-4000-8000-000000000001', '7d000000-0000-4000-8000-000000000001', $1, $2, 'done',
               now() - interval '7 days', now() - interval '7 days' + interval '30 minutes')
       on conflict (id) do nothing`,
      [PATIENT.id, DOCTOR.id],
    );
    await client.query(
      `insert into public.treatment_plans (id, patient_id, doctor_id, title, status)
       values ('7f000000-0000-4000-8000-000000000001', $1, $2, 'Туршилт титэм', 'active') on conflict (id) do nothing`,
      [PATIENT.id, DOCTOR.id],
    );
    await client.query(
      `insert into public.treatment_steps (id, plan_id, service_id, tooth, seq, status, price) values
         ('7f100000-0000-4000-8000-000000000001', '7f000000-0000-4000-8000-000000000001', $1, 45, 1, 'done', 80000),
         ('7f100000-0000-4000-8000-000000000002', '7f000000-0000-4000-8000-000000000001', $1, 46, 2, 'planned', 120000)
       on conflict (id) do nothing`,
      [FILLING],
    );
    await client.query(
      `insert into public.invoices (id, patient_id, total) values ($1, $2, 200000) on conflict (id) do nothing`,
      [INVOICE, PATIENT.id],
    );
  } finally {
    await client.end();
  }
});

/** Opens /app as the fake Google user and collects errors. */
/** `firstRun` keeps the install guide; other tests have seen it already. */
async function openPatientApp(page: Page, path = '/app', firstRun = false): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.addInitScript((e) => localStorage.setItem('dev-auth-email', e), EMAIL);
  if (!firstRun) await page.addInitScript(() => localStorage.setItem('app-install-guide-seen', '1'));
  await page.goto(`${REAL}${path}`);
  return errors;
}

/** The patient menu: the side list on wide screens, the chip row on phones (Canva /app). */
const menu = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Өвчтөний цэс' })
    .or(page.getByRole('group', { name: 'Өвчтөний цэс' }))
    .filter({ visible: true });

async function openPatientRecord(page: Page): Promise<void> {
  await rail(page).getByRole('button', { name: 'Өвчтөн' }).click();
  await page.getByRole('tab', { name: 'Бүгд' }).click();
  await page.getByTestId('patient-row').filter({ hasText: PATIENT.name }).click();
  await expect(page.getByTestId('patient-record')).toBeVisible();
}

test('ресепшнд «Апп холбох код» товч байхгүй; холбогдсон өвчтөнд суулгах заавар гарна', async ({ page, browser }) => {
  const errors = await openAs(page, 'reception');
  await openPatientRecord(page);
  // Round 2, change 8: patients sign in by phone and SMS code, so the 8-digit link button is gone.
  await expect(page.getByRole('button', { name: 'Апп холбох код' })).toHaveCount(0);
  expect(errors).toEqual([]);

  // Setup for the next tests: link the fake Google account of the earlier flow through the API.
  const api = (path: string, email: string) =>
    fetch(`${REAL}/api${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer dev:${email}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
  const made = await api(`/patients/${PATIENT.id}/link-code`, 'demo.reception@example.com');
  expect(made.status).toBe(201);
  const { code } = (await made.json()) as { code: string };
  const app = await browser.newPage();
  const appErrors = await openPatientApp(app, '/app', true);
  const linked = await fetch(`${REAL}/api/me/link-code`, {
    method: 'POST',
    headers: { Authorization: `Bearer dev:${EMAIL}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  expect(linked.status).toBe(200);
  await app.reload();
  const guide = app.getByTestId('install-guide');
  await expect(guide).toBeVisible();
  await expect(guide.getByRole('img')).toHaveCount(0);
  await expect(guide.locator('svg')).toHaveCount(3);
  await guide.getByRole('tab', { name: 'iPhone' }).click();
  await expect(guide).toContainText('Хуваалцах');
  await guide.getByRole('button', { name: 'Ойлголоо' }).click();
  // Signed in: the Canva "Миний цагууд" page with the patient's own name.
  await expect(app.getByRole('heading', { name: 'Миний цагууд' })).toBeVisible();
  await expect(app.locator('body')).toContainText(PATIENT.name);
  // Shown once only.
  await app.reload();
  // Signed in: the Canva "Миний цагууд" page with the patient's own name.
  await expect(app.getByRole('heading', { name: 'Миний цагууд' })).toBeVisible();
  await expect(app.locator('body')).toContainText(PATIENT.name);
  await expect(app.getByTestId('install-guide')).toHaveCount(0);
  expect(appErrors).toEqual([]);
  await app.close();
});

test('ресепшн үлдэгдлийг хувааж, өвчтөн дараагийн төлөх огноог харна', async ({ page, browser }) => {
  const errors = await openAs(page, 'reception');
  await rail(page).getByRole('button', { name: 'Төлбөр' }).click();
  await page.goto(`${REAL}/staff#/payments/all/${INVOICE}`);
  const card = page.getByTestId('instalments');
  await card.getByRole('button', { name: 'Хуваарь гаргах' }).click();
  const dialog = page.getByRole('dialog', { name: 'Хуваан төлөх хуваарь' });
  await expect(dialog).toContainText('Нийлбэр 200,000₮ / үлдэгдэл 200,000₮');
  await dialog.getByRole('button', { name: 'Хадгалах' }).click();
  await toast(page, 'Хуваарь хадгаллаа');
  await expect(card.getByTestId('instalment-next')).toContainText('66,666₮');
  expect(errors).toEqual([]);

  const app = await browser.newPage();
  const appErrors = await openPatientApp(app, '/app/payments');
  await expect(app.getByTestId('invoice').getByTestId('next-payment')).toContainText('Дараагийн төлөлт');
  await expect(app.getByTestId('invoice').getByTestId('next-payment')).toContainText('66,666₮');
  expect(appErrors).toEqual([]);
  await app.close();
});

test('өвчтөн: дараагийн алхам ба үнэ, тодорхойлолтын PDF', async ({ page }) => {
  const errors = await openPatientApp(page, '/app/treatment');
  await expect(page.getByTestId('next-step')).toContainText('шүд 46');
  await expect(page.getByTestId('next-step')).toContainText('Ойролцоогоор 120,000₮');
  await page.getByRole('tab', { name: 'Түүх' }).click();
  await page.getByRole('button', { name: 'Тодорхойлолт (PDF)' }).click();
  const sheet = page.getByRole('dialog', { name: 'Тодорхойлолт' });
  await sheet.getByRole('tab', { name: 'Ажил олгогчид' }).click();
  const download = page.waitForEvent('download');
  await sheet.getByRole('button', { name: 'PDF татах' }).click();
  expect((await download).suggestedFilename()).toBe('todorkhoilolt.pdf');
  expect(errors).toEqual([]);
});

test('өвчтөн цаг цуцлахад хамгийн ойрын сул цагийг санал болгож, нэг товчоор дахин авна', async ({ page }) => {
  const errors = await openPatientApp(page, '/app/bookings');
  await page
    .getByTestId('appointment-card')
    .filter({ hasText: DOCTOR.name })
    .getByRole('button', { name: 'Цуцлах' })
    .click();
  await page
    .getByRole('dialog', { name: 'Цагаа цуцлах уу?' })
    .getByRole('button', { name: 'Тийм, цуцлах' })
    .click();
  const rebook = page.getByTestId('rebook');
  await expect(rebook.getByTestId('nearest-slot')).toBeVisible();
  await rebook.getByRole('button', { name: 'Энэ цагийг авах' }).click();
  await expect(rebook.getByRole('status')).toContainText('Шинэ цаг баталгаажлаа');
  await rebook.getByRole('button', { name: 'Хаах' }).click();
  expect(errors).toEqual([]);
});

test('шинэ захиалгад өмнө үзүүлсэн эмч эхэнд', async ({ page }) => {
  const errors = await openPatientApp(page);
  await page.getByRole('button', { name: 'Шинэ цаг захиалах' }).click();
  const box = page.getByTestId('new-booking');
  await box.getByRole('button', { name: /Төв салбар/ }).click();
  await box
    .getByRole('button', { name: /Шүдний ломбо/ })
    .first()
    .click();
  // The first button is "Буцах"; the first choice follows it.
  const firstChoice = box.getByRole('button').nth(1);
  await expect(firstChoice).toContainText(DOCTOR.name);
  await expect(firstChoice).toContainText('Өмнө үзүүлсэн эмч');
  expect(errors).toEqual([]);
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
    await page.screenshot({
      path: `docs/screenshots/r4/app-tools-${name}-${mode.width}-${mode.scheme}.jpg`,
      fullPage: true,
      quality: 70,
    });
  }
}

for (const mode of MODES) {
  test(`${mode.width}px, ${mode.scheme === 'dark' ? 'харанхуй' : 'цайвар'}: өвчтөний аппын шинэ дэлгэц алдаагүй`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: mode.width, height: mode.height },
      colorScheme: mode.scheme,
    });
    const app = await context.newPage();
    const errors = await openPatientApp(app, '/app', true);
    await expect(app.getByTestId('install-guide')).toBeVisible();
    await shot(app, 'install-guide', mode);
    await app.getByTestId('install-guide').getByRole('button', { name: 'Ойлголоо' }).click();
    await expect(app.getByRole('heading', { name: 'Миний цагууд' })).toBeVisible();
    await shot(app, 'home', mode);
    await menu(app).getByRole('button', { name: 'Эмчилгээ' }).click();
    await expect(app.getByTestId('next-step')).toBeVisible();
    await shot(app, 'treatment', mode);
    await app.getByRole('tab', { name: 'Түүх' }).click();
    await app.getByRole('button', { name: 'Тодорхойлолт (PDF)' }).click();
    await shot(app, 'reference-letter', mode);
    await app.getByRole('dialog').getByRole('button', { name: 'Хаах', exact: true }).first().click();
    await menu(app).getByRole('button', { name: 'Төлбөр' }).click();
    await expect(app.getByTestId('invoice')).toBeVisible();
    // The next instalment is shown with its invoice (the Canva /app has no home tab).
    await expect(app.getByTestId('next-payment')).toBeVisible();
    await shot(app, 'payments', mode);
    await menu(app).getByRole('button', { name: 'Миний профайл' }).click();
    await shot(app, 'profile', mode);
    expect(errors).toEqual([]);

    const linkPage = await context.newPage();
    const linkErrors: string[] = [];
    linkPage.on('pageerror', (e) => linkErrors.push(e.message));
    await linkPage.addInitScript(() => localStorage.setItem('dev-auth-email', 'e2e.newcomer2d@example.com'));
    await linkPage.goto(`${REAL}/app`);
    await expect(linkPage.getByPlaceholder('Утасны дугаар (8 орон)')).toBeVisible();
    await shot(linkPage, 'link-code', mode);
    expect(linkErrors).toEqual([]);

    const staff = await context.newPage();
    const staffErrors = await openAs(staff, 'reception');
    await staff.goto(`${REAL}/staff#/payments/all/${INVOICE}`);
    await expect(staff.getByTestId('instalments')).toBeVisible();
    await shot(staff, 'staff-instalments', mode);
    await openPatientRecord(staff);
    await expect(staff.getByRole('button', { name: 'Апп холбох код' })).toHaveCount(0);
    expect(staffErrors).toEqual([]);
    await context.close();
  });
}
