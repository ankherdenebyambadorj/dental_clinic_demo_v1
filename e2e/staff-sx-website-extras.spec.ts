import { expect, test, type Browser, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { EMAILS, openAs, rail, toast } from './support/staff';

// Step 3F: Messenger, map, reviews, FAQ, offers, blog and English on the real server, all fake data.
test.describe.configure({ mode: 'serial' });

const REAL = 'http://localhost:5175';
const ADMIN = { Authorization: `Bearer dev:${EMAILS.admin}` };
const BRANCH = '10000000-0000-4000-8000-000000000001';
const ROOM = '20000000-0000-4000-8000-0000000003f1';
const FILLING = '40000000-0000-4000-8000-000000000002';
const DOCTOR = { id: '30000000-0000-4000-8000-0000000003f1', email: 'e2e.doctor3f@example.com' };
const PATIENT = { id: '60000000-0000-4000-8000-0000000003f1', name: 'Туршилт Сэтгэгдэл', phone: '99003601' };
const VISITS = ['76000000-0000-4000-8000-0000000003f1', '76000000-0000-4000-8000-0000000003f2'];
const MESSENGER = 'https://m.me/e2e-clinic';
const SHOTS = 'docs/screenshots/3f';

async function sql(text: string, values: unknown[] = []): Promise<void> {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query(text, values);
  } finally {
    await client.end();
  }
}

/** Two finished visits with ratings: one the patient agreed to publish, one not. */
test.beforeAll(async () => {
  await sql(
    `insert into public.staff (id, email, full_name, role, branch_id) values ($1, $2, 'Туршилт Эмч Ану', 'doctor', $3)
     on conflict (id) do nothing`,
    [DOCTOR.id, DOCTOR.email, BRANCH],
  );
  await sql(
    `insert into public.rooms (id, branch_id, name) values ($1, $2, 'Е2Е 3F өрөө') on conflict (id) do nothing`,
    [ROOM, BRANCH],
  );
  await sql(`insert into public.patients (id, full_name, phone) values ($1, $2, $3) on conflict (id) do nothing`, [
    PATIENT.id,
    PATIENT.name,
    PATIENT.phone,
  ]);
  for (const [i, visit] of VISITS.entries()) {
    const appt = `75000000-0000-4000-8000-0000000003f${i + 1}`;
    const start = `date_trunc('hour', now()) - interval '${i + 1} day'`;
    await sql(
      `insert into public.appointments
         (id, branch_id, room_id, doctor_id, patient_id, service_id, starts_at, ends_at, status, source)
       values ($1, $2, $3, $4, $5, $6, ${start}, ${start} + interval '45 minutes', 'done', 'staff')
       on conflict (id) do nothing`,
      [appt, BRANCH, ROOM, DOCTOR.id, PATIENT.id, FILLING],
    );
    await sql(
      `insert into public.visits (id, appointment_id, patient_id, doctor_id, status, started_at, finished_at)
       values ($1, $2, $3, $4, 'done', now() - interval '${i + 1} day', now() - interval '${i + 1} day' + interval '45 minutes')
       on conflict (id) do nothing`,
      [visit, appt, PATIENT.id, DOCTOR.id],
    );
  }
  await sql(
    `insert into public.visit_ratings (visit_id, patient_id, doctor_id, stars, comment, publish_consent) values
       ($1, $3, $4, 5, 'Эмч маш эелдэг, огт өвдөөгүй.', true),
       ($2, $3, $4, 3, 'Удаан хүлээлээ.', false)
     on conflict (visit_id) do nothing`,
    [VISITS[0], VISITS[1], PATIENT.id, DOCTOR.id],
  );
});

test.afterAll(async () => {
  // Other specs share this database: back to the defaults (no chat button, no map, Mongolian only).
  await sql(
    `update public.settings set messenger_url = '', latitude = null, longitude = null, english_enabled = false,
       clinic_name_en = ''`,
  );
  await sql(`update public.promotions set active = false`);
});

async function visitor(browser: Browser, width = 1440, height = 900) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  // The map is Google's page: a stand-in keeps the test offline.
  await page.route('https://maps.google.com/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<body style="margin:0;background:#dfe9f5">map</body>' }),
  );
  return { page, errors, close: () => context.close() };
}

async function websiteTab(page: Page) {
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tablist', { name: 'Профайл хэсгүүд' }).getByRole('tab', { name: 'Вэбсайт' }).click();
}

test('админ Messenger, байршил, англи хувилбар, урамшуулал, асуулт, нийтлэл оруулна', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await websiteTab(page);

  const settings = page.getByTestId('website-settings-card');
  // Refused: not an m.me link.
  await settings.getByLabel('Messenger холбоос').fill('https://facebook.com/e2e');
  await settings.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(settings.getByRole('alert')).toContainText('https://m.me/');
  await settings.getByLabel('Messenger холбоос').fill(MESSENGER);
  await settings.getByLabel('Өргөрөг').fill('47.918');
  await settings.getByLabel('Уртраг').fill('106.917');
  await settings.getByRole('switch', { name: /англи хувилбар/ }).click();
  await settings.getByLabel('Эмнэлгийн нэр англиар').fill('E2E Dental Clinic');
  await settings.getByRole('button', { name: 'Хадгалах' }).click();
  await toast(page, 'Хадгаллаа');

  // Offer: an end date in the past is refused, then today is accepted.
  const promos = page.getByTestId('promotions-card');
  await promos.getByRole('button', { name: 'Урамшуулал нэмэх' }).click();
  const offer = page.getByRole('dialog', { name: 'Урамшуулал нэмэх' });
  await offer.getByLabel('Урамшууллын гарчиг').fill('Шинэ жилийн 20% хөнгөлөлт');
  await offer.getByLabel('Тайлбар', { exact: true }).fill('Шүд цайруулалтад.');
  await offer.getByLabel('Гарчиг англиар').fill('New Year 20% off');
  await offer.getByLabel('Дуусах өдөр').fill('2020-01-01');
  await offer.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(offer.getByRole('alert')).toContainText('Дуусах өдөр');
  await offer.getByLabel('Дуусах өдөр').fill('2099-12-31');
  await offer.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(promos.getByTestId('promotion-row').filter({ hasText: 'Шинэ жилийн 20% хөнгөлөлт' })).toBeVisible();

  const faqs = page.getByTestId('faq-card');
  await faqs.getByRole('button', { name: 'Асуулт нэмэх' }).click();
  const faq = page.getByRole('dialog', { name: 'Асуулт нэмэх' });
  await faq.getByLabel('Асуулт', { exact: true }).fill('Хүүхдэд тохирох уу?');
  await faq.getByLabel('Хариулт', { exact: true }).fill('Тийм, хүүхдийн булантай.');
  await faq.getByLabel('Асуулт англиар').fill('Is it good for children?');
  await faq.getByLabel('Хариулт англиар').fill('Yes, we have a kids corner.');
  await faq.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(faqs.getByTestId('faq-row').filter({ hasText: 'Хүүхдэд тохирох уу?' })).toBeVisible();

  const posts = page.getByTestId('posts-card');
  await posts.getByRole('button', { name: 'Нийтлэл бичих' }).click();
  const post = page.getByRole('dialog', { name: 'Нийтлэл бичих' });
  await post.getByLabel('Нийтлэлийн гарчиг').fill('Хүүхдийн шүдийг хэзээ үзүүлэх вэ');
  await post.getByLabel('Нийтлэлийн хаяг').fill('Буруу хаяг');
  await post.getByLabel('Товч агуулга', { exact: true }).fill('Анхны шүд ургаснаас хойш жил тутам.');
  await post.getByLabel('Нийтлэл', { exact: true }).fill('Эхний догол мөр.\n\nХоёр дахь догол мөр.');
  await post.getByRole('switch', { name: 'Вэбсайтад нийтлэх' }).click();
  await post.getByRole('button', { name: 'Хадгалах' }).click();
  // Refused: the address must be Latin.
  await expect(post.getByRole('alert')).toContainText('латин');
  await post.getByLabel('Нийтлэлийн хаяг').fill('huuhdiin-shud');
  await post.getByRole('button', { name: 'Хадгалах' }).click();
  await toast(page, 'нийтэллээ');
  await expect(posts.getByTestId('post-row').filter({ hasText: 'Хүүхдийн шүдийг' })).toContainText('Нийтэлсэн');

  if (process.env.SCREENSHOTS)
    await page.screenshot({
      path: `${SHOTS}/admin-website-1440.jpg`,
      quality: 70,
      fullPage: true,
      animations: 'disabled',
    });
  // Only the three refusals above (each also logs one browser line).
  const refusals = errors.filter((e) => e.startsWith('400 '));
  expect(refusals.sort()).toEqual(['400 /api/admin/posts', '400 /api/admin/promotions', '400 /api/settings']);
  expect(errors.filter((e) => !e.startsWith('400 ') && !e.includes('status of 400'))).toEqual([]);
});

test('зөвшөөрсөн үнэлгээг админ батлахад вэбсайтад гарна; зөвшөөрөөгүйг батлахгүй', async ({ page, request }) => {
  // Refused on the server: the patient did not agree to publish.
  const refused = await request.post(`${REAL}/api/ratings/${VISITS[1]}/approval`, {
    headers: ADMIN,
    data: { approved: true },
  });
  expect(refused.status()).toBe(409);
  expect((await refused.json()).code).toBe('no_consent');
  const reception = await request.post(`${REAL}/api/ratings/${VISITS[0]}/approval`, {
    headers: { Authorization: `Bearer dev:${EMAILS.reception}` },
    data: { approved: true },
  });
  expect(reception.status()).toBe(403);

  // Not on the website until approved.
  const before = await (await request.get(`${REAL}/api/public/reviews`)).json();
  expect(JSON.stringify(before)).not.toContain('огт өвдөөгүй');

  const errors = await openAs(page, 'admin');
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page
    .getByRole('tablist', { name: 'Профайл хэсгүүд' })
    .getByRole('tab', { name: /Тайлан/ })
    .click();
  const row = page.getByTestId('rating-row').filter({ hasText: 'огт өвдөөгүй' });
  await row.getByRole('switch', { name: /Вэбсайтад харуулах/ }).click();
  await toast(page, 'Вэбсайтад гарлаа');
  await expect(page.getByTestId('rating-row').filter({ hasText: 'Удаан хүлээлээ' }).getByRole('switch')).toHaveCount(0);
  expect(errors).toEqual([]);

  const after = await (await request.get(`${REAL}/api/public/reviews`)).json();
  expect(JSON.stringify(after)).toContain('огт өвдөөгүй');
  expect(JSON.stringify(after)).not.toContain(PATIENT.name);
  expect(JSON.stringify(after)).not.toContain('Удаан хүлээлээ');
});

test('нүүрэнд урамшуулал, сэтгэгдэл; холбоо барих хуудсанд газрын зураг, "Зам заах"', async ({ browser }) => {
  const v = await visitor(browser);
  // Canva pages: promotions on /pricing, reviews on /about.
  await v.page.goto(`${REAL}/pricing`);
  await expect(v.page.getByTestId('site-promotion').filter({ hasText: 'Шинэ жилийн 20% хөнгөлөлт' })).toContainText(
    '2099.12.31',
  );
  await v.page.goto(`${REAL}/about`);
  const review = v.page.getByTestId('site-review').filter({ hasText: 'огт өвдөөгүй' });
  await expect(review).toBeVisible();
  await expect(review).not.toContainText(PATIENT.name);
  await expect(v.page.getByTestId('messenger').getByRole('link', { name: /Messenger/ })).toHaveAttribute(
    'href',
    MESSENGER,
  );
  if (process.env.SCREENSHOTS) {
    await review.scrollIntoViewIfNeeded();
    await v.page.screenshot({ path: `${SHOTS}/site-reviews-1440.jpg`, quality: 70, animations: 'disabled' });
  }

  await v.page.goto(`${REAL}/contact`);
  const map = v.page.getByTestId('site-map').locator('iframe');
  await expect(map).toHaveAttribute('src', /maps\.google\.com\/maps\?q=47\.918,106\.917/);
  await expect(v.page.getByRole('link', { name: 'Зам заах' })).toHaveAttribute(
    'href',
    'https://www.google.com/maps/dir/?api=1&destination=47.918,106.917',
  );
  if (process.env.SCREENSHOTS) {
    await v.page.getByTestId('site-map').scrollIntoViewIfNeeded();
    await v.page.screenshot({ path: `${SHOTS}/site-contact-map-1440.jpg`, quality: 70, animations: 'disabled' });
  }
  expect(v.errors).toEqual([]);
  await v.close();
});

test('ажлын бус цагт Messenger-ийн хажууд "Цаг захиалах"; ажлын цагт зөвхөн Messenger', async ({ browser }) => {
  const closed = await visitor(browser);
  // Sunday 11:00 in Ulaanbaatar: no branch works.
  await closed.page.clock.setFixedTime(new Date('2026-12-20T03:00:00Z'));
  await closed.page.goto(`${REAL}/faq`);
  const chat = closed.page.getByTestId('messenger');
  await expect(chat).toHaveAttribute('data-open', 'no');
  await expect(chat.getByRole('link', { name: 'Цаг захиалах' })).toHaveAttribute('href', '/book');
  await expect(closed.page.getByTestId('site-faq').filter({ hasText: 'Хүүхдэд тохирох уу?' })).toBeVisible();
  if (process.env.SCREENSHOTS)
    await closed.page.screenshot({
      path: `${SHOTS}/site-faq-chat-closed-1440.jpg`,
      quality: 70,
      animations: 'disabled',
    });
  expect(closed.errors).toEqual([]);
  await closed.close();

  const open = await visitor(browser);
  // Wednesday 11:00 in Ulaanbaatar.
  await open.page.clock.setFixedTime(new Date('2026-12-16T03:00:00Z'));
  await open.page.goto(`${REAL}/faq`);
  await expect(open.page.getByTestId('messenger')).toHaveAttribute('data-open', 'yes');
  await expect(open.page.getByTestId('messenger').getByRole('link', { name: 'Цаг захиалах' })).toHaveCount(0);
  expect(open.errors).toEqual([]);
  await open.close();

  // Phone: a round Messenger icon above the booking bar, which is the booking link.
  const phone = await visitor(browser, 390, 844);
  await phone.page.clock.setFixedTime(new Date('2026-12-20T03:00:00Z'));
  await phone.page.goto(`${REAL}/faq`);
  const icon = phone.page.getByTestId('messenger').getByRole('link', { name: 'Messenger-ээр бичих' });
  await expect(icon).toBeVisible();
  await expect(phone.page.getByTestId('messenger').getByRole('link', { name: 'Цаг захиалах' })).toBeHidden();
  const [iconBox, barBox] = [await icon.boundingBox(), await phone.page.getByTestId('sticky-book').boundingBox()];
  expect(iconBox && barBox && iconBox.y + iconBox.height).toBeLessThanOrEqual(barBox?.y ?? 0);
  if (process.env.SCREENSHOTS)
    await phone.page.screenshot({ path: `${SHOTS}/site-faq-390.jpg`, quality: 70, animations: 'disabled' });
  expect(phone.errors).toEqual([]);
  await phone.close();
});

test('блог: жагсаалт, нийтлэлийн хуудас, гарчиг ба meta; sitemap.xml-д орно', async ({ browser, request }) => {
  const v = await visitor(browser);
  await v.page.goto(`${REAL}/blog`);
  await v.page.getByTestId('site-post').filter({ hasText: 'Хүүхдийн шүдийг' }).click();
  await expect(v.page).toHaveURL(/\/blog\/huuhdiin-shud$/);
  await expect(v.page.getByRole('heading', { level: 1, name: 'Хүүхдийн шүдийг хэзээ үзүүлэх вэ' })).toBeVisible();
  await expect(v.page.getByTestId('site-article').locator('p')).toHaveCount(2);
  await expect(v.page).toHaveTitle(/^Хүүхдийн шүдийг хэзээ үзүүлэх вэ · /);
  if (process.env.SCREENSHOTS)
    await v.page.screenshot({ path: `${SHOTS}/site-article-1440.jpg`, quality: 70, animations: 'disabled' });
  expect(v.errors).toEqual([]);
  await v.close();

  const sitemap = await request.get(`${REAL}/sitemap.xml`);
  expect(sitemap.headers()['content-type']).toContain('application/xml');
  const xml = await sitemap.text();
  expect(xml).toContain(`<loc>${REAL}/blog/huuhdiin-shud</loc>`);
  expect(xml).toContain(`<loc>${REAL}/faq</loc>`);
  // A missing article is a clear 404, not an empty page.
  expect((await request.get(`${REAL}/api/public/posts/no-such-post`)).status()).toBe(404);
});

test('МН / EN товчоор англи болгоно; админы англи талбар, эмнэлгийн англи нэр харагдана', async ({ browser }) => {
  const v = await visitor(browser);
  await v.page.goto(`${REAL}/faq`);
  const nav = v.page.getByRole('navigation', { name: 'Вэбсайтын цэс' });
  await nav.getByRole('button', { name: 'EN' }).click();
  const navEn = v.page.getByRole('navigation', { name: 'Website menu' });
  await expect(navEn).toContainText('E2E Dental Clinic');
  await expect(navEn.getByRole('link', { name: 'Services' })).toBeVisible();
  await expect(v.page.getByRole('heading', { level: 1, name: 'FAQ' })).toBeVisible();
  await expect(v.page.getByTestId('site-faq').filter({ hasText: 'Is it good for children?' })).toBeVisible();
  await expect(v.page.locator('html')).toHaveAttribute('lang', 'en');
  // The choice stays after a reload; the home page shows the English offer.
  // Canva pages: promotions on /pricing, reviews on /about.
  await v.page.goto(`${REAL}/pricing`);
  await expect(v.page.getByTestId('site-promotion').filter({ hasText: 'New Year 20% off' })).toBeVisible();
  if (process.env.SCREENSHOTS)
    await v.page.screenshot({ path: `${SHOTS}/site-home-en-1440.jpg`, quality: 70, animations: 'disabled' });
  await v.page.getByRole('navigation', { name: 'Website menu' }).getByRole('button', { name: 'МН' }).click();
  await expect(v.page.getByRole('navigation', { name: 'Вэбсайтын цэс' })).toBeVisible();
  expect(v.errors).toEqual([]);
  await v.close();
});
