import { expect, test, type Page } from '@playwright/test';

const CLINIC = {
  name: 'Туршилтын Шүдний Эмнэлэг',
  phone: '77001122',
  address: '',
  logoUrl: null,
  siteUrl: null,
  branches: [],
};

/** The API is faked here: these tests only check the screens. */
async function fakeApi(page: Page, opts: { clinic?: object; me?: object } = {}) {
  await page.route('**/api/public/clinic', (r) => r.fulfill({ json: opts.clinic ?? CLINIC }));
  await page.route('**/api/public/auth-config', (r) => r.fulfill({ json: { mode: 'dev' } }));
  await page.route('**/api/me', (r) => r.fulfill({ json: opts.me ?? { kind: 'none', email: 'x@example.com' } }));
}

test('нэвтрэх дэлгэц эмнэлгийн нэр, нэг товчтой', async ({ page }) => {
  await fakeApi(page);
  await page.goto('/');
  await expect(page.getByTestId('clinic-name')).toHaveText(CLINIC.name);
  await expect(page.getByRole('button')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Google-ээр нэвтрэх' })).toBeVisible();
  await expect(page).toHaveTitle(CLINIC.name);
});

test('ажилтан биш хэрэглэгч эрхгүй гэсэн мэдээлэл харна', async ({ page }) => {
  await fakeApi(page);
  await page.addInitScript(() => localStorage.setItem('dev-auth-email', 'stranger@example.com'));
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('Таны эрх нээгдээгүй байна. Админдаа хандана уу.');
});

test('frame дотор товч дарахад шинэ таб нээнэ', async ({ page, context }) => {
  await fakeApi(page);
  await context.route('**/api/public/clinic', (r) => r.fulfill({ json: CLINIC }));
  await context.route('**/api/public/auth-config', (r) => r.fulfill({ json: { mode: 'dev' } }));
  await page.setContent('<iframe src="http://localhost:5174/app" style="width:600px;height:700px"></iframe>');
  const frame = page.frameLocator('iframe');
  const popupPromise = context.waitForEvent('page');
  await frame.getByRole('button', { name: 'Google-ээр нэвтрэх' }).click();
  const popup = await popupPromise;
  await popup.waitForLoadState();
  expect(new URL(popup.url()).pathname).toBe('/app');
});

test('утас хоосон бол утасны мөрийг нууна', async ({ page }) => {
  const pending = { kind: 'patient', status: 'pending', account: { phone: '99110011', fullName: '' }, patient: null };
  await fakeApi(page, { me: pending, clinic: { ...CLINIC, phone: null } });
  await page.addInitScript(() => localStorage.setItem('dev-auth-email', 'p@example.com'));
  await page.goto('/app');
  await expect(page.getByRole('status')).toContainText('хүлээж байна');
  await expect(page.getByText('Ресепшн:')).toHaveCount(0);
});

test('утас байвал утасны мөрийг харуулна', async ({ page }) => {
  const pending = { kind: 'patient', status: 'pending', account: { phone: '99110011', fullName: '' }, patient: null };
  await fakeApi(page, { me: pending });
  await page.addInitScript(() => localStorage.setItem('dev-auth-email', 'p@example.com'));
  await page.goto('/app');
  await expect(page.getByRole('link', { name: CLINIC.phone })).toHaveAttribute('href', `tel:${CLINIC.phone}`);
});
