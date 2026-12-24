import { expect, test, type Page } from '@playwright/test';

/** The API is faked here: these tests check the screens. booking-real.spec.ts uses the real server. */
const HOURS = {
  mon: ['09:00', '18:00'],
  tue: ['09:00', '18:00'],
  wed: ['09:00', '18:00'],
  thu: ['09:00', '18:00'],
  fri: ['09:00', '18:00'],
  sat: ['10:00', '15:00'],
};
const CLINIC = {
  name: 'Туршилтын Шүдний Эмнэлэг',
  phone: '70110022',
  address: '',
  logoUrl: null,
  siteUrl: 'https://clinic.example.com/',
  facebookUrl: null,
  instagramUrl: null,
  hours: {},
  branches: [],
};
const OPTIONS = {
  branches: [
    { id: 'b1', name: 'Төв салбар', address: 'Туршилтын гудамж 1', phone: '70110033', hours: HOURS },
    { id: 'b2', name: 'Зүүн салбар', address: '', phone: null, hours: HOURS },
  ],
  services: [
    { id: 's1', name: 'Ломбо', minutes: 30, price: 150000 },
    { id: 's2', name: 'Зөвлөгөө', minutes: 15, price: 0 },
  ],
  doctors: [
    {
      id: 'd1',
      fullName: 'Туршилт Эмч Болд',
      branchId: 'b1',
      photoUrl: null,
      qualifications: '',
      experienceYears: null,
    },
    {
      id: 'd2',
      fullName: 'Туршилт Эмч Сарнай',
      branchId: 'b2',
      photoUrl: null,
      qualifications: '',
      experienceYears: null,
    },
  ],
};
const SLOTS = [
  { startsAt: '2030-01-07T02:00:00.000Z', time: '10:00' },
  { startsAt: '2030-01-07T02:30:00.000Z', time: '10:30' },
];

interface FakeOpts {
  clinic?: object;
  booking?: (body: Record<string, unknown>) => { status: number; json: object };
}

async function fakeApi(page: Page, opts: FakeOpts = {}) {
  const bodies: Record<string, unknown>[] = [];
  await page.route('**/api/public/clinic', (r) => r.fulfill({ json: opts.clinic ?? CLINIC }));
  await page.route('**/api/public/booking-options', (r) => r.fulfill({ json: OPTIONS }));
  await page.route('**/api/public/free-slots?*', (r) => r.fulfill({ json: { slots: SLOTS } }));
  await page.route('**/api/public/bookings', (r) => {
    const body = r.request().postDataJSON() as Record<string, unknown>;
    bodies.push(body);
    const reply = opts.booking?.(body) ?? { status: 201, json: { appointment: { id: 'x', status: 'confirmed' } } };
    return r.fulfill({ status: reply.status, json: reply.json });
  });
  return bodies;
}

async function pickUntilInfo(page: Page, branch = 'Төв салбар') {
  await page.getByRole('group', { name: 'Салбар сонгох' }).getByRole('button', { name: branch }).click();
  await page.getByRole('button', { name: /Ломбо/ }).click();
  await page.getByRole('button', { name: /Аль ч эмч/ }).click();
  await page.getByRole('group', { name: 'Өдөр сонгох' }).getByRole('button').first().click();
  await page.getByRole('group', { name: 'Цаг сонгох' }).getByRole('button', { name: '10:00' }).click();
}

async function fillUntilConfirm(page: Page, branch = 'Төв салбар') {
  await pickUntilInfo(page, branch);
  await page.getByLabel('Нэр', { exact: true }).fill('Туршилт Бат');
  await page.getByLabel('Утасны дугаар').fill('88001122');
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
}

test('эмнэлгийн нэр гарчиг болж, вэб сайт руу холбоостой', async ({ page }) => {
  await fakeApi(page);
  await page.goto('/book');
  await expect(page).toHaveTitle(CLINIC.name);
  await expect(page.getByRole('link', { name: CLINIC.name }).first()).toHaveAttribute('href', CLINIC.siteUrl);
  await expect(page.getByTestId('step-counter')).toHaveText('1 / 6');
});

test('бүх алхмыг дуусгаж, сонгосон салбарын утсыг харуулна', async ({ page }) => {
  const bodies = await fakeApi(page);
  await page.goto('/book');
  await fillUntilConfirm(page);
  await expect(
    page.getByText('Сул цаг сонгосон тул захиалга шууд баталгаажна. Солих, цуцлах бол 24 цагийн өмнө залгана.'),
  ).toBeVisible();
  await expect(page.getByTestId('step-counter')).toHaveText('6 / 6');
  await page.getByRole('button', { name: 'Цаг баталгаажуулах' }).click();
  await expect(page.getByTestId('done-phone')).toHaveText('Солих, цуцлах бол 70110033 дугаарт залгана уу.');
  expect(bodies[0]).toMatchObject({
    branchId: 'b1',
    serviceId: 's1',
    doctorId: null,
    startsAt: SLOTS[0].startsAt,
    phone: '88001122',
  });
});

test('салбарт утас байхгүй бол эмнэлгийн утсыг, аль нь ч байхгүй бол ерөнхий текстийг харуулна', async ({ page }) => {
  await fakeApi(page);
  await page.goto('/book');
  await fillUntilConfirm(page, 'Зүүн салбар');
  await page.getByRole('button', { name: 'Цаг баталгаажуулах' }).click();
  await expect(page.getByTestId('done-phone')).toHaveText('Солих, цуцлах бол 70110022 дугаарт залгана уу.');

  const other = await page.context().newPage();
  await fakeApi(other, { clinic: { ...CLINIC, phone: null } });
  await other.goto('/book');
  await fillUntilConfirm(other, 'Зүүн салбар');
  await other.getByRole('button', { name: 'Цаг баталгаажуулах' }).click();
  await expect(other.getByTestId('done-phone')).toHaveText('Солих, цуцлах бол эмнэлэг рүү залгана уу.');
});

test('нэр, утас буруу бол талбарын доор алдаа гаргана', async ({ page }) => {
  await fakeApi(page);
  await page.goto('/book');
  await pickUntilInfo(page);
  await page.getByLabel('Нэр', { exact: true }).fill('Б');
  await page.getByLabel('Утасны дугаар').fill('88001122');
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  await expect(page.getByRole('alert')).toContainText('2 тэмдэгт');
  await page.getByLabel('Нэр', { exact: true }).fill('Бо');
  await page.getByLabel('Утасны дугаар').fill('8800112');
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  await expect(page.getByRole('alert')).toContainText('8 оронтой');
});

test('салбар солиход тохирохгүй эмч арилж, эмчийн алхам руу буцна', async ({ page }) => {
  await fakeApi(page);
  await page.goto('/book');
  await page.getByRole('group', { name: 'Салбар сонгох' }).getByRole('button', { name: 'Төв салбар' }).click();
  await page.getByRole('button', { name: /Ломбо/ }).click();
  await page.getByRole('button', { name: /Туршилт Эмч Болд/ }).click();
  await expect(page.getByTestId('step-counter')).toHaveText('3 / 6');
  await page.getByRole('button', { name: 'Үйлчилгээ засах' }).click();
  await page.getByRole('group', { name: 'Салбар сонгох' }).getByRole('button', { name: 'Зүүн салбар' }).click();
  await expect(page.getByTestId('step-counter')).toHaveText('2 / 6');
  await expect(page.getByRole('button', { name: /Туршилт Эмч Болд/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Туршилт Эмч Сарнай/ })).toBeVisible();
});

test('цаг саяхан авагдсан бол цагийн алхам руу монгол мессежтэй буцна', async ({ page }) => {
  const message = 'Энэ цагийг саяхан өөр хүн захиалчихлаа. Өөр цаг сонгоно уу.';
  await fakeApi(page, { booking: () => ({ status: 409, json: { code: 'slot_taken', message } }) });
  await page.goto('/book');
  await fillUntilConfirm(page);
  await page.getByRole('button', { name: 'Цаг баталгаажуулах' }).click();
  await expect(page.getByTestId('step-counter')).toHaveText('4 / 6');
  await expect(page.getByRole('alert')).toHaveText(message);
  await page.getByRole('group', { name: 'Цаг сонгох' }).getByRole('button', { name: '10:30' }).click();
  await expect(page.getByRole('button', { name: 'Цаг баталгаажуулах' })).toBeVisible();
});

test('Буцах өмнөх алхам руу шилжинэ', async ({ page }) => {
  await fakeApi(page);
  await page.goto('/book');
  await page.getByRole('group', { name: 'Салбар сонгох' }).getByRole('button', { name: 'Төв салбар' }).click();
  await page.getByRole('button', { name: /Ломбо/ }).click();
  await expect(page.getByTestId('step-counter')).toHaveText('2 / 6');
  await page.getByRole('button', { name: 'Буцах' }).click();
  await expect(page.getByTestId('step-counter')).toHaveText('1 / 6');
});
