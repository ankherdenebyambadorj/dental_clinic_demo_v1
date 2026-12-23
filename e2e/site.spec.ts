import { expect, test, type Page } from '@playwright/test';

/** The public website. The API is faked; only fake data. */
const CLINIC = {
  name: 'Туршилтын Шүдний Эмнэлэг',
  phone: '70110022',
  address: 'Улаанбаатар, Туршилтын гудамж 1',
  logoUrl: null,
  siteUrl: null,
  facebookUrl: null,
  instagramUrl: null,
  hours: {},
  branches: [
    {
      name: 'Төв салбар',
      address: 'Туршилтын гудамж 1',
      phone: '70110033',
      hours: {
        mon: ['09:00', '18:00'],
        tue: ['09:00', '18:00'],
        wed: ['09:00', '18:00'],
        thu: ['09:00', '18:00'],
        fri: ['09:00', '18:00'],
        sat: ['10:00', '14:00'],
      },
    },
    { name: 'Зүүн салбар', address: 'Туршилтын гудамж 9', phone: null, hours: { mon: ['10:00', '17:00'] } },
  ],
};
const OPTIONS = {
  branches: [
    { id: 'b1', name: 'Төв салбар', address: 'Туршилтын гудамж 1', phone: '70110033', hours: CLINIC.branches[0].hours },
    { id: 'b2', name: 'Зүүн салбар', address: 'Туршилтын гудамж 9', phone: null, hours: CLINIC.branches[1].hours },
  ],
  services: [
    { id: 's1', name: 'Үзлэг', minutes: 30, price: 20000 },
    { id: 's2', name: 'Ломбо', minutes: 60, price: 150000 },
    { id: 's3', name: 'Зөвлөгөө', minutes: 15, price: 0 },
  ],
  doctors: [
    { id: 'd1', fullName: 'Туршилт Эмч Болд', branchId: 'b1', photoUrl: null, qualifications: 'Ортодонт', experienceYears: 12 },
    { id: 'd2', fullName: 'Туршилт Эмч Сарнай', branchId: 'b2', photoUrl: null, qualifications: '', experienceYears: null },
  ],
};

async function open(page: Page, path: string, clinic: object = CLINIC): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api/public/clinic', (r) => r.fulfill({ json: clinic }));
  await page.route('**/api/public/booking-options', (r) => r.fulfill({ json: OPTIONS }));
  await page.goto(path);
  await expect(page.getByRole('navigation', { name: 'Вэбсайтын цэс' })).toContainText(CLINIC.name);
  return errors;
}

/** The Canva top bar has five links; the home page is the logo and the results page is in the footer. */
const PAGES = [
  ['/', 'Эрүүл шүд, гэрэлтэй инээмсэглэл', null],
  ['/about', 'Таны инээмсэглэлд зориулсан эмнэлэг', 'Бидний тухай'],
  ['/services', 'Үйлчилгээ', 'Үйлчилгээ'],
  ['/dentists', 'Манай эмч нар', 'Эмч нар'],
  ['/pricing', 'Үнийн жагсаалт', 'Үнэ'],
  ['/results', 'Үр дүн ба манай орчин', null],
  ['/contact', 'Холбоо барих', 'Холбоо барих'],
] as const;

for (const [path, heading, link] of PAGES) {
  test(`${path} хуудас нээгдэж, цэсэнд идэвхтэй, алдаагүй`, async ({ page }) => {
    const errors = await open(page, path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    const nav = page.getByRole('navigation', { name: 'Вэбсайтын цэс' });
    if (link) await expect(nav.getByRole('link', { name: link, exact: true })).toHaveAttribute('aria-current', 'page');
    else await expect(nav.locator('[aria-current="page"]')).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Цаг захиалах' })).toHaveAttribute('href', '/book');
    await expect(page.locator('footer')).toContainText(CLINIC.name);
    await expect(page).toHaveTitle(CLINIC.name);
    expect(errors).toEqual([]);
  });
}

test('нүүр хуудас үйлчилгээ, эмч, тоог серверээс авна', async ({ page }) => {
  await open(page, '/');
  await expect(page.getByTestId('site-service')).toHaveCount(3);
  await expect(page.getByTestId('site-service').filter({ hasText: 'Ломбо' })).toContainText('150,000₮');
  await expect(page.getByTestId('site-doctor')).toHaveCount(2);
  // The counts are on /about in the Canva design.
  await page.goto('/about');
  const stats = page.getByTestId('about-stats');
  await expect(stats.locator('.s-card').filter({ hasText: 'салбар' })).toContainText('2');
  await expect(stats.locator('.s-card').filter({ hasText: 'эмч' })).toContainText('2');
});

test('үнийн хүснэгт үйлчилгээ бүрийг ₮-өөр, 0 бол "Үнэгүй"', async ({ page }) => {
  await open(page, '/pricing');
  const rows = page.getByTestId('price-table').locator('tbody tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.filter({ hasText: 'Үзлэг' })).toContainText('20,000₮');
  await expect(rows.filter({ hasText: 'Зөвлөгөө' })).toContainText('Үнэгүй');
});

test('эмч нарыг салбараар шүүнэ', async ({ page }) => {
  await open(page, '/dentists');
  await expect(page.getByTestId('site-doctor')).toHaveCount(2);
  await page.getByRole('button', { name: 'Зүүн салбар' }).click();
  await expect(page.getByTestId('site-doctor')).toHaveCount(1);
  await expect(page.getByTestId('site-doctor')).toContainText('Туршилт Эмч Сарнай');
  await page.getByRole('button', { name: 'Бүх салбар' }).click();
  await expect(page.getByTestId('site-doctor')).toHaveCount(2);
});

test('холбоо барих хуудас утас, салбар, ажиллах цагийг харуулна', async ({ page }) => {
  await open(page, '/contact');
  await expect(page.locator('main').getByRole('link', { name: CLINIC.phone }).first()).toHaveAttribute(
    'href',
    `tel:${CLINIC.phone}`,
  );
  await expect(page.getByTestId('site-branch')).toHaveCount(2);
  await expect(page.getByTestId('site-branch').first()).toContainText('Даваа–Баасан 09:00–18:00');
});

test('тохиргооны сошиал хаяг, эмнэлгийн ажлын цагийг вэб сайт харуулна', async ({ page }) => {
  const clinic = {
    ...CLINIC,
    facebookUrl: 'https://facebook.example/test-clinic',
    instagramUrl: 'https://instagram.example/test-clinic',
    hours: { mon: ['08:00', '20:00'], tue: ['08:00', '20:00'] },
  };
  const errors = await open(page, '/contact', clinic);
  const footer = page.locator('footer');
  await expect(footer.getByRole('link', { name: 'Facebook' })).toHaveAttribute('href', clinic.facebookUrl);
  await expect(footer.getByRole('link', { name: 'Instagram' })).toHaveAttribute('href', clinic.instagramUrl);
  await expect(footer).toContainText('08:00–20:00');
  await expect(footer).not.toContainText('Бямба 10:00–14:00');
  expect(errors).toEqual([]);
});

test('сошиал хаяг хоосон бол холбоос харагдахгүй, салбарын цагийг авна', async ({ page }) => {
  await open(page, '/contact');
  const footer = page.locator('footer');
  await expect(footer.getByRole('link', { name: 'Facebook' })).toHaveCount(0);
  await expect(footer).toContainText('09:00–18:00');
});

test('хуучин ажилтны холбоос (/#хэсэг) /staff руу шилжинэ', async ({ page }) => {
  await page.route('**/api/public/clinic', (r) => r.fulfill({ json: CLINIC }));
  await page.route('**/api/public/auth-config', (r) => r.fulfill({ json: { mode: 'dev' } }));
  await page.goto('/#patients');
  await expect(page).toHaveURL(/\/staff#patients$/);
  await expect(page.getByRole('button', { name: 'Google-ээр нэвтрэх' })).toBeVisible();
});

test('мэдэгдэхгүй хаяг "Хуудас олдсонгүй"', async ({ page }) => {
  await open(page, '/nope');
  await expect(page.getByRole('heading', { name: 'Хуудас олдсонгүй' })).toBeVisible();
});

test('утсан дээр цэсийн товч цэс нээж, хуудас хэвтээ чиглэлд илүү гарахгүй', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await open(page, '/');
  await page.getByRole('button', { name: 'Цэс нээх' }).click();
  await expect(page.getByTestId('site-menu').getByRole('link', { name: 'Эмч нар' })).toBeVisible();
  await page.getByRole('button', { name: 'Цэсийг хаах' }).click();
  for (const path of ['/', '/services', '/pricing', '/contact']) {
    await page.goto(path);
    await expect(page.locator('main h1')).toBeVisible();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, path).toBeLessThanOrEqual(390);
  }
  expect(errors).toEqual([]);
});
