import { createHash } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { openAs, rail, toast } from './support/staff';

// Step 3E: family links and ratings after a visit (fake data only).
// The file name sorts after staff-roles, whose "soon" appointment must not expire first.
test.describe.configure({ mode: 'serial' });

const REAL = 'http://localhost:5175';
const BRANCH = '10000000-0000-4000-8000-000000000001';
const ROOM = '20000000-0000-4000-8000-0000000003e1';
const FILLING = '40000000-0000-4000-8000-000000000002';
const DOCTOR = {
  id: '30000000-0000-4000-8000-0000000003e1',
  email: 'e2e.doctor3e@example.com',
  name: 'Туршилт Эмч Номин',
};
const PARENT = { id: '60000000-0000-4000-8000-0000000003e1', name: 'Туршилт Ээж', phone: '99003501' };
const CHILD = { id: '60000000-0000-4000-8000-0000000003e2', name: 'Туршилт Бяцхан', phone: '99003502' };
const PARENT_EMAIL = 'e2e.family.parent@example.com';
const REVIEW_URL = 'https://g.page/r/e2e-clinic/review';

/** The development sign-in's user id for an e-mail (server/auth/verifier.ts). */
function devUserId(email: string): string {
  const h = createHash('sha256').update(email).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function sql(text: string, values: unknown[] = []): Promise<void> {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query(text, values);
  } finally {
    await client.end();
  }
}

/** Parent finished a visit yesterday; the child has an appointment in three days. */
test.beforeAll(async () => {
  await sql(
    `insert into public.staff (id, email, full_name, role, branch_id) values ($1, $2, $3, 'doctor', $4)
     on conflict (id) do nothing`,
    [DOCTOR.id, DOCTOR.email, DOCTOR.name, BRANCH],
  );
  await sql(
    `insert into public.rooms (id, branch_id, name) values ($1, $2, 'Е2Е 3E өрөө') on conflict (id) do nothing`,
    [ROOM, BRANCH],
  );
  for (const p of [PARENT, CHILD]) {
    await sql(`insert into public.patients (id, full_name, phone) values ($1, $2, $3) on conflict (id) do nothing`, [
      p.id,
      p.name,
      p.phone,
    ]);
  }
  const appt = (id: string, patient: string, start: string, status: string) =>
    sql(
      `insert into public.appointments
         (id, branch_id, room_id, doctor_id, patient_id, service_id, starts_at, ends_at, status, source)
       values ($1, $2, $3, $4, $5, $6, ${start}, ${start} + interval '45 minutes', $7, 'staff')
       on conflict (id) do nothing`,
      [id, BRANCH, ROOM, DOCTOR.id, patient, FILLING, status],
    );
  await appt('75000000-0000-4000-8000-0000000003e1', PARENT.id, `date_trunc('hour', now()) - interval '1 day'`, 'done');
  await appt(
    '75000000-0000-4000-8000-0000000003e2',
    CHILD.id,
    `date_trunc('day', now()) + interval '3 days 2 hours'`,
    'confirmed',
  );
  await sql(
    `insert into public.visits (id, appointment_id, patient_id, doctor_id, status, started_at, finished_at)
     values ('76000000-0000-4000-8000-0000000003e1', '75000000-0000-4000-8000-0000000003e1', $1, $2, 'done',
             now() - interval '1 day', now() - interval '1 day' + interval '45 minutes')
     on conflict (id) do nothing`,
    [PARENT.id, DOCTOR.id],
  );
  await sql(
    `insert into public.patient_accounts (auth_user_id, email, phone, full_name, status, patient_id)
     values ($1, $2, $3, $4, 'linked', $5) on conflict (auth_user_id) do nothing`,
    [devUserId(PARENT_EMAIL), PARENT_EMAIL, PARENT.phone, PARENT.name, PARENT.id],
  );
});

test.afterAll(async () => {
  // Other specs share this database: back to the default (no link).
  await sql(`update public.settings set google_review_url = ''`);
});

async function appPage(browser: Browser, colorScheme: 'light' | 'dark' = 'light') {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.addInitScript((e) => localStorage.setItem('dev-auth-email', e), PARENT_EMAIL);
  await page.addInitScript(() => localStorage.setItem('app-install-guide-seen', '1'));
  await page.goto(`${REAL}/app`);
  // Signed in: the Canva "Миний цагууд" page with the patient's own name.
  await expect(page.getByRole('heading', { name: 'Миний цагууд' })).toBeVisible();
  await expect(page.locator('body')).toContainText(PARENT.name);
  return { page, errors };
}

/** The patient menu: the side list on wide screens, the chip row on phones (Canva /app). */
const menu = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Өвчтөний цэс' })
    .or(page.getByRole('group', { name: 'Өвчтөний цэс' }))
    .filter({ visible: true });

async function profileTab(page: Page, name: string): Promise<void> {
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tablist', { name: 'Профайл хэсгүүд' }).getByRole('tab', { name }).click();
}

test('админ Google review холбоос тохируулна; буруу хаягийг татгалзана', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await profileTab(page, 'Эмнэлэг');
  const card = page.getByTestId('social-hours-card');
  const field = card.getByRole('textbox', { name: 'Google review холбоос' });
  await field.fill('http://not-secure.example');
  await card.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(card).toContainText('https://-ээр эхэлнэ');
  await field.fill(REVIEW_URL);
  await card.getByRole('button', { name: 'Хадгалах' }).click();
  await toast(page, /Хадгаллаа/);
  expect(errors.filter((e) => !e.includes('400'))).toEqual([]);
});

test('ресепшн хүүхдийг эцэг эхэд холбоно; давхар холбохыг татгалзана', async ({ page }) => {
  const errors = await openAs(page, 'reception');
  await page.goto(`${REAL}/staff#/patients/all/${PARENT.id}`);
  const card = page.getByTestId('family-card');
  await expect(card).toContainText('Холбосон хүүхэд алга');
  for (const attempt of [1, 2]) {
    await card.getByRole('button', { name: 'Хүүхэд холбох' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Хүүхэд хайх' }).fill('Бяцхан');
    await dialog.getByTestId('child-options').getByRole('button', { name: 'Холбох' }).click();
    if (attempt === 1) {
      await toast(page, 'Хүүхдийг холболоо');
    } else {
      await expect(dialog).toContainText('аль хэдийн гэр бүлээр холбогдсон');
      if (process.env.SCREENSHOTS)
        await dialog.screenshot({
          path: 'docs/screenshots/3e/staff-link-again-1440.jpg',
          quality: 70,
          animations: 'disabled',
        });
      await dialog.getByRole('button', { name: 'Хаах' }).click();
    }
  }
  await expect(card.getByTestId('family-row')).toContainText(`${CHILD.name} · хүүхэд`);
  if (process.env.SCREENSHOTS)
    await card.screenshot({ path: 'docs/screenshots/3e/staff-family-1440.jpg', quality: 70, animations: 'disabled' });
  // The only refusal on this page is the second link (409).
  expect(errors.filter((e) => !e.includes('409'))).toEqual([]);
});

test('эцэг эх аппаасаа хүүхдийнхээ цаг, эмчилгээг харна', async ({ browser }) => {
  const { page, errors } = await appPage(browser);
  // Family is on "Миний профайл" in the Canva /app pages.
  await menu(page).getByRole('button', { name: 'Миний профайл' }).click();
  const family = page.getByTestId('family-card');
  await family.getByRole('button', { name: new RegExp(CHILD.name) }).click();
  const overview = page.getByTestId('child-overview');
  await expect(overview).toContainText('Зөвхөн харах');
  await expect(overview).toContainText('Шүдний ломбо');
  await expect(overview).toContainText(DOCTOR.name);
  await expect(overview.getByTestId('child-balance')).toContainText('0₮');
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: 'docs/screenshots/3e/app-child-390-light.jpg', quality: 70, animations: 'disabled' });
  expect(errors).toEqual([]);
});

test('өвчтөн үзлэгээ 5 одоор үнэлж, Google review холбоос харна; дахин асуухгүй', async ({ browser }) => {
  const { page, errors } = await appPage(browser);
  const card = page.getByTestId('rating-card');
  await expect(card).toContainText('Үзлэгээ үнэлнэ үү');
  await expect(card.getByRole('button', { name: 'Илгээх' })).toBeDisabled();
  await card.getByRole('button', { name: '5 од' }).click();
  await card.getByRole('textbox', { name: 'Сэтгэгдэл' }).fill('Эмч маш эелдэг, өвдөөгүй.');
  await card.getByRole('switch', { name: 'Нэргүйгээр вэбсайтад нийтлэхийг зөвшөөрнө' }).click();
  if (process.env.SCREENSHOTS)
    await card.screenshot({
      path: 'docs/screenshots/3e/app-rating-390-light.jpg',
      quality: 70,
      animations: 'disabled',
    });
  await card.getByRole('button', { name: 'Илгээх' }).click();
  await expect(card).toContainText('Үнэлгээ өгсөнд баярлалаа!');
  await expect(card.getByRole('link', { name: 'Google дээр сэтгэгдэл үлдээх' })).toHaveAttribute('href', REVIEW_URL);
  if (process.env.SCREENSHOTS)
    await card.screenshot({
      path: 'docs/screenshots/3e/app-rating-thanks-390.jpg',
      quality: 70,
      animations: 'disabled',
    });
  await page.reload();
  // Signed in: the Canva "Миний цагууд" page with the patient's own name.
  await expect(page.getByRole('heading', { name: 'Миний цагууд' })).toBeVisible();
  await expect(page.locator('body')).toContainText(PARENT.name);
  await expect(page.getByTestId('rating-card')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('харанхуй горим: гэр бүлийн хэсэг алдаагүй, хэвтээ гүйлгэхгүй', async ({ browser }) => {
  const { page, errors } = await appPage(browser, 'dark');
  await menu(page).getByRole('button', { name: 'Миний профайл' }).click();
  await page
    .getByTestId('family-card')
    .getByRole('button', { name: new RegExp(CHILD.name) })
    .click();
  await expect(page.getByTestId('child-overview')).toContainText('Шүдний ломбо');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: 'docs/screenshots/3e/app-child-390-dark.jpg', quality: 70, animations: 'disabled' });
  expect(errors).toEqual([]);
});

test('админ сарын үнэлгээ, дунджийг харна', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await profileTab(page, 'Тайлан, цалин');
  const card = page.getByTestId('ratings-card');
  const row = card.getByTestId('rating-row').filter({ hasText: PARENT.name });
  await expect(row).toContainText('Эмч маш эелдэг, өвдөөгүй.');
  await expect(row).toContainText('Нийтлэхийг зөвшөөрсөн');
  await expect(card.getByTestId('ratings-average')).toBeVisible();
  if (process.env.SCREENSHOTS)
    await card.screenshot({ path: 'docs/screenshots/3e/admin-ratings-1440.jpg', quality: 70, animations: 'disabled' });
  expect(errors).toEqual([]);
});
