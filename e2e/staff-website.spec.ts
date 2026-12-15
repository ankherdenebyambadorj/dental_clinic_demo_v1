import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import pg from 'pg';
import sharp from 'sharp';
import { E2E_DATABASE_URL } from './global-setup';
import { EMAILS, openAs, rail, toast } from './support/staff';

// Step 2E website and /book on the real server and a local database, all fake data.
test.describe.configure({ mode: 'serial' });

const REAL = 'http://localhost:5175';
const PATIENT = { id: '60000000-0000-4000-8000-0000000002e1', name: 'Туршилт Инээмсэглэл', phone: '99002401' };
const ADMIN = { Authorization: `Bearer dev:${EMAILS.admin}` };

const picture = (width: number, height: number, color: string) =>
  sharp({ create: { width, height, channels: 3, background: color } })
    .jpeg()
    .toBuffer();

/** A patient with a "before" and an "after" photo, uploaded through the API as the admin. */
test.beforeAll(async ({ request }) => {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query(
      `insert into public.patients (id, full_name, phone) values ($1, $2, $3) on conflict (id) do nothing`,
      [PATIENT.id, PATIENT.name, PATIENT.phone],
    );
  } finally {
    await client.end();
  }
  for (const [kind, color] of [
    ['before', '#c9b27a'],
    ['after', '#f4f1ea'],
  ] as const) {
    await uploadPhoto(request, kind, await picture(900, 675, color));
  }
});

async function uploadPhoto(request: APIRequestContext, kind: 'before' | 'after', buffer: Buffer) {
  const up = await request.post(`${REAL}/api/patients/${PATIENT.id}/files`, {
    headers: ADMIN,
    multipart: { file: { name: `${kind}.jpg`, mimeType: 'image/jpeg', buffer } },
  });
  expect(up.status()).toBe(201);
  const { file } = (await up.json()) as { file: { id: string } };
  const set = await request.patch(`${REAL}/api/files/${file.id}/kind`, { headers: ADMIN, data: { kind } });
  expect(set.status()).toBe(200);
}

/** A website visitor: collects console errors, page errors and failed responses. */
async function visit(page: Page, path: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.goto(`${REAL}${path}`);
  return errors;
}

test.describe('утсан дээр', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('доод талд "Цаг захиалах" товч, үйлчилгээ "-аас эхлэх" үнэтэй, сонголт /book руу дамжина', async ({ page }) => {
    const errors = await visit(page, '/services');
    const sticky = page.getByTestId('sticky-book');
    await expect(sticky).toBeVisible();
    const box = await sticky.boundingBox();
    expect(box && box.y + box.height).toBeGreaterThan(780);
    const filling = page.getByTestId('site-service').filter({ hasText: 'Шүдний ломбо' });
    await expect(filling.getByTestId('service-price')).toHaveText('80,000₮-аас эхлэх');
    await expect(filling).toContainText('45 мин');
    await filling.getByRole('link', { name: 'Цаг захиалах' }).click();
    await expect(page).toHaveURL(/\/book\?service=/);
    // The service is chosen already: after the branch comes the doctor.
    await page.getByRole('button', { name: /Төв салбар/ }).click();
    await expect(page.getByRole('heading', { name: /эмч/i })).toBeVisible();
    await expect(page.getByLabel('Таны сонголт')).toContainText('Шүдний ломбо');
    await expect(page.getByTestId('sticky-book')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test('эмч бүрийн ойрын сул цаг харагдаж, эмчийн холбоос салбар, эмчийг сонгосон /book нээнэ', async ({ page }) => {
  const errors = await visit(page, '/dentists');
  const doctor = page.getByTestId('site-doctor').filter({ hasText: 'Демо Эмч Сарнай' });
  await expect(doctor.getByTestId('doctor-nearest')).toContainText('Ойрын сул цаг:');
  await doctor.getByRole('link', { name: 'Цаг авах' }).click();
  await expect(page).toHaveURL(/\/book\?doctor=/);
  // The branch and doctor are known: the service is asked, then the day (the doctor step is skipped).
  await expect(page.getByLabel('Таны сонголт')).toContainText('Төв салбар');
  await page.getByRole('button', { name: /Шүдний ломбо/ }).click();
  await expect(page.getByRole('heading', { name: 'Аль өдөр ирэх вэ?' })).toBeVisible();
  await expect(page.getByLabel('Таны сонголт')).toContainText('Демо Эмч Сарнай');
  expect(errors).toEqual([]);
});

test('/book: "Хамгийн ойрын сул цаг" цаг сонгож, илгээсний дараа календарийн файл татна', async ({ page }) => {
  const errors = await visit(page, '/book');
  await page.getByRole('button', { name: /Төв салбар/ }).click();
  await page.getByRole('button', { name: /Үзлэг, зөвлөгөө/ }).click();
  await page.getByRole('button', { name: /Аль ч эмч/ }).click();
  await page.getByRole('button', { name: 'Хамгийн ойрын сул цаг' }).click();
  await expect(page.getByRole('textbox', { name: 'Нэр' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Нэр' }).fill('Туршилт Календарь');
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  await page.getByRole('textbox', { name: 'Утас (8 орон)' }).fill('99002402');
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  await page.getByRole('button', { name: 'Захиалга илгээх' }).click();
  await expect(page.getByTestId('booking-done')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Календарьт нэмэх' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('tsag.ics');
  const text = await (await file.createReadStream()).toArray();
  expect(Buffer.concat(text).toString()).toContain('BEGIN:VEVENT');
  expect(errors).toEqual([]);
});

test('админ галерей, аппын зураг оруулж, зөвшөөрөлтэй өвчтөний үр дүнг нийтэлнэ', async ({ page, browser }) => {
  // Many screens in one test: CI machines are slower than the 30 s default allows.
  test.slow();
  const errors = await openAs(page, 'admin');
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tab', { name: 'Эмнэлэг' }).click();
  const card = page.getByTestId('website-media');
  const gallery = card.getByTestId('site-images-gallery');
  await gallery.getByRole('textbox', { name: 'Тайлбар (заавал биш)' }).fill('Хүлээлгийн өрөө');
  await gallery.getByLabel('Галерей сонгох').setInputFiles({
    name: 'room.jpg',
    mimeType: 'image/jpeg',
    buffer: await picture(2400, 1600, '#9fc3e0'),
  });
  await expect(gallery.locator('img')).toHaveCount(1);
  await card
    .getByTestId('site-images-app')
    .getByLabel('Аппын дэлгэцийн зураг сонгох')
    .setInputFiles({
      name: 'app.png',
      mimeType: 'image/jpeg',
      buffer: await picture(390, 844, '#dbe2ef'),
    });
  await expect(card.getByTestId('site-images-app').locator('img')).toHaveCount(1);

  // The result needs the patient's consent first.
  await rail(page).getByRole('button', { name: 'Өвчтөн' }).click();
  await page.getByRole('tab', { name: 'Бүгд' }).click();
  await page.getByTestId('patient-row').filter({ hasText: PATIENT.name }).click();
  await page.getByRole('tab', { name: 'Зураг, баримт' }).click();
  await page.getByTestId('patient-files').getByRole('button', { name: 'Вэбсайт' }).click();
  const dialog = page.getByTestId('site-photos');
  await dialog.getByRole('button', { name: 'Бичгээр зөвшөөрсөн гэж бүртгэх' }).click();
  await toast(page, 'Зөвшөөрлийг бүртгэлээ.');
  await dialog.getByRole('textbox', { name: 'Гарчиг (өвчтөний нэргүй)' }).fill('Цайруулалт');
  await dialog.getByRole('button', { name: 'Сүүлийн "өмнө, дараа" зургийг нийтлэх' }).click();
  await toast(page, 'Вэбсайтад нийтэллээ.');
  expect(errors).toEqual([]);

  const visitor = await browser.newPage();
  const visitorErrors = await visit(visitor, '/');
  await expect(visitor.getByTestId('site-gallery').locator('img')).toHaveCount(1);
  await expect(visitor.getByTestId('site-gallery').locator('img')).toHaveAttribute('loading', 'lazy');
  await expect(visitor.getByTestId('site-app').locator('img')).toHaveCount(1);
  await expect(visitor.getByTestId('site-app').getByRole('link', { name: 'Аппаа нээх' })).toHaveAttribute(
    'href',
    '/app',
  );
  await visitor.goto(`${REAL}/results`);
  const results = visitor.getByTestId('site-results');
  await expect(results).toContainText('Цайруулалт');
  await expect(results).not.toContainText(PATIENT.name);
  expect(visitorErrors).toEqual([]);
  await visitor.close();
});

test('хямд утас: blur, хөдөлгөөнгүй хөнгөн горим', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 }));
  const page = await context.newPage();
  const errors = await visit(page, '/');
  await expect(page.locator('html')).toHaveAttribute('data-lite', '1');
  const blur = await page
    .locator('.gi-glass')
    .first()
    .evaluate((el) => getComputedStyle(el).backdropFilter);
  expect(blur).toBe('none');
  await expect(page.locator('.gi-orb').first()).toBeHidden();
  expect(errors).toEqual([]);
  await context.close();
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
      path: `docs/screenshots/2e/${name}-${mode.width}-${mode.scheme}.jpg`,
      fullPage: true,
      quality: 70,
    });
  }
}

for (const mode of MODES) {
  test(`${mode.width}px, ${mode.scheme === 'dark' ? 'харанхуй' : 'цайвар'}: вэбсайтын шинэ хэсэг алдаагүй`, async ({
    browser,
  }) => {
    // Many screens in one test: CI machines are slower than the 30 s default allows.
    test.slow();
    const context = await browser.newContext({
      viewport: { width: mode.width, height: mode.height },
      colorScheme: mode.scheme,
    });
    const page = await context.newPage();
    const errors = await visit(page, '/');
    await expect(page.getByTestId('site-app')).toBeVisible();
    await shot(page, 'home', mode);
    await page.goto(`${REAL}/services`);
    await expect(page.getByTestId('service-price').first()).toBeVisible();
    await shot(page, 'services', mode);
    await page.goto(`${REAL}/dentists`);
    await expect(page.getByTestId('doctor-nearest').first()).toBeVisible();
    await shot(page, 'doctors', mode);
    await page.goto(`${REAL}/results`);
    await expect(page.getByTestId('site-results')).toBeVisible();
    await shot(page, 'results', mode);
    await page.goto(`${REAL}/book`);
    await page.getByRole('button', { name: /Төв салбар/ }).click();
    await page.getByRole('button', { name: /Үзлэг, зөвлөгөө/ }).click();
    await page.getByRole('button', { name: /Аль ч эмч/ }).click();
    await expect(page.getByRole('button', { name: 'Хамгийн ойрын сул цаг' })).toBeVisible();
    await shot(page, 'book-nearest', mode);
    expect(errors).toEqual([]);

    const staff = await context.newPage();
    const staffErrors = await openAs(staff, 'admin');
    await rail(staff).getByRole('button', { name: 'Профайл' }).click();
    await staff.getByRole('tab', { name: 'Эмнэлэг' }).click();
    await expect(staff.getByTestId('website-media')).toBeVisible();
    await staff.getByTestId('website-media').scrollIntoViewIfNeeded();
    await shot(staff, 'staff-website-media', mode);
    expect(staffErrors).toEqual([]);
    await context.close();
  });
}
