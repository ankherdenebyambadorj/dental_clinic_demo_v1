import { expect, test, type Page } from '@playwright/test';

/** The API is faked: these tests check the patient app screens only. Fake data. */
const CLINIC = {
  name: 'Туршилтын Шүдний Эмнэлэг',
  phone: '77001122',
  address: '',
  logoUrl: null,
  siteUrl: null,
  facebookUrl: null,
  instagramUrl: null,
  hours: {},
  branches: [
    { name: 'Төв салбар', address: '', phone: '77001133', hours: { mon: ['09:00', '18:00'] } },
    { name: 'Зүүн салбар', address: '', phone: null, hours: { mon: ['09:00', '18:00'] } },
  ],
};
const ME = {
  kind: 'patient',
  status: 'linked',
  account: { phone: '99110011', fullName: 'Туршилт Бат' },
  patient: { id: 'p1', fullName: 'Туршилт Бат', phone: '99110011' },
};
const inDays = (d: number, hour = 2) => new Date(Date.now() + d * 86_400_000 + hour * 3_600_000).toISOString();
const appt = (over: object) => ({
  id: 'a1',
  startsAt: inDays(3),
  endsAt: inDays(3, 3),
  status: 'confirmed',
  branchName: 'Төв салбар',
  doctorName: 'Эмч Болд',
  serviceName: 'Ломбо',
  moveCount: 0,
  lateCancel: false,
  changedByClinic: false,
  cancelReason: null,
  actions: {
    cancel: 'free',
    move: 'allowed',
    freeUntil: inDays(2),
    note: '2026.12.16 10:00 хүртэл чөлөөтэй цуцалж, сольж болно.',
  },
  ...over,
});
const RULES = {
  freeHours: 24,
  lockHours: 2,
  maxMoves: 2,
  texts: ['Цаг эхлэхээс 24 ба түүнээс дээш цагийн өмнө чөлөөтэй цуцалж, сольж болно.'],
  howToPay: ['Төлбөрөө эмнэлгийн ресепшнд төлнө: Бэлэн, Карт, Данс.', 'Аппаар онлайн төлбөр хийх боломжгүй.'],
};
const TREATMENT = {
  plans: [
    {
      id: 'pl1',
      title: 'Ломбо эмчилгээ',
      status: 'active',
      createdAt: inDays(-10),
      doctorName: 'Эмч Болд',
      steps: [
        { id: 's1', seq: 1, tooth: 16, status: 'done', serviceName: 'Ломбо' },
        { id: 's2', seq: 2, tooth: 26, status: 'planned', serviceName: 'Ломбо' },
      ],
    },
  ],
  progress: { done: 1, total: 2 },
  history: [],
};
const FILES = [
  { id: 'f1', mimeType: 'image/png', sizeBytes: 10, originalName: 'xray-16.png', createdAt: inDays(-5) },
  { id: 'f2', mimeType: 'application/pdf', sizeBytes: 10, originalName: 'zovlomj.pdf', createdAt: inDays(-5) },
];
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

interface Fake {
  clinic?: object;
  me?: object;
  appointments?: object[];
  rules?: object;
  writes?: string[];
}

async function fakeApi(page: Page, opts: Fake = {}) {
  const writes = opts.writes ?? [];
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api/, '');
    if (req.method() !== 'GET') {
      writes.push(`${req.method()} ${path}`);
      if (path === '/me/preferences') return route.fulfill({ json: req.postDataJSON() });
      return route.fulfill({ json: { appointment: { id: 'new' } } });
    }
    const json: Record<string, unknown> = {
      '/public/clinic': opts.clinic ?? CLINIC,
      '/public/auth-config': { mode: 'dev' },
      '/me': opts.me ?? ME,
      '/me/appointments': { appointments: opts.appointments ?? [appt({})] },
      '/me/invoices': {
        invoices: [{ id: 'i1', total: 150000, paid: 50000, refunded: 0, balance: 100000, createdAt: inDays(-3) }],
      },
      '/me/treatment': TREATMENT,
      '/me/rules': opts.rules ?? RULES,
      '/me/preferences': { remindersEnabled: true },
      '/me/files': { files: FILES },
      '/me/files/f1/link': { url: '/fake-signed/xray.png', expiresIn: 300 },
      '/me/files/f2/link': { url: '/fake-signed/doc.pdf', expiresIn: 300 },
      '/public/booking-options': {
        branches: [
          {
            id: 'b1',
            name: 'Төв салбар',
            address: '',
            hours: {
              mon: ['09:00', '18:00'],
              tue: ['09:00', '18:00'],
              wed: ['09:00', '18:00'],
              thu: ['09:00', '18:00'],
              fri: ['09:00', '18:00'],
              sat: ['10:00', '15:00'],
            },
          },
        ],
        services: [{ id: 's1', name: 'Ломбо', minutes: 30, price: 50000 }],
        doctors: [{ id: 'd1', fullName: 'Эмч Болд', branchId: 'b1' }],
      },
      '/me/available-times': { times: [inDays(1, 1)] },
      '/me/nearest-time': { slot: null },
    };
    if (path in json) return route.fulfill({ json: json[path] });
    return route.fulfill({ status: 404, json: { code: 'not_found', message: 'Олдсонгүй' } });
  });
  await page.route('**/fake-signed/**', (r) => r.fulfill({ body: PNG_1PX, contentType: 'image/png' }));
  await page.addInitScript(() => {
    localStorage.setItem('dev-auth-email', 'patient@example.com');
    // A returning user: the first-run install guide (staff-patient-tools.spec.ts) was already seen.
    localStorage.setItem('app-install-guide-seen', '1');
  });
  return writes;
}

test('холбогдоогүй бол хүлээх текст ба зөвхөн захиалгын холбоос', async ({ page }) => {
  const pending = { kind: 'patient', status: 'pending', account: { phone: '99110011', fullName: '' }, patient: null };
  await fakeApi(page, { me: pending });
  await page.goto('/app');
  await expect(page.getByRole('status')).toHaveText('Бүртгэл холбогдохыг хүлээж байна');
  await expect(page.getByRole('main').getByRole('link', { name: 'Цаг захиалах' })).toHaveAttribute('href', '/book');
  await expect(page.getByRole('navigation', { name: 'Өвчтөний цэс' })).toHaveCount(0);
});

test('Миний цагууд: эмнэлгийн нэр, цэс, дараагийн цаг, товчнууд, дүрэм, явц, үлдэгдэл, эмч', async ({ page }) => {
  await fakeApi(page);
  await page.goto('/app');
  await expect(page.getByTestId('clinic-name')).toHaveText(CLINIC.name);
  await expect(page.getByRole('heading', { name: 'Миний цагууд' })).toBeVisible();
  const menu = page.getByRole('navigation', { name: 'Өвчтөний цэс' });
  for (const tab of ['Миний цагууд', 'Эмчилгээ', 'Төлбөр', 'Миний профайл', 'Мэдэгдэл', 'Гарах']) {
    await expect(menu.getByRole('button', { name: tab })).toBeVisible();
  }
  const card = page.getByTestId('appointment-card');
  await expect(card).toContainText('Эмч Болд');
  await expect(card.getByRole('button', { name: 'Шилжүүлэх' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Цуцлах' })).toBeVisible();
  await expect(card).toContainText('хүртэл чөлөөтэй цуцалж, сольж болно.');
  await page.getByRole('button', { name: 'Дүрэм' }).click();
  await expect(page.getByRole('dialog', { name: 'Дүрэм' })).toContainText(RULES.texts[0]);
  await page.getByRole('button', { name: 'Хаах' }).click();
  // The old home tab's cards moved to the page each belongs to (Canva has no home tab).
  await menu.getByRole('button', { name: 'Эмчилгээ' }).click();
  await expect(page.getByTestId('progress')).toHaveText('1/2 алхам хийгдсэн');
  await menu.getByRole('button', { name: 'Төлбөр' }).click();
  await expect(page.getByTestId('total-balance')).toHaveText('100,000₮');
  await menu.getByRole('button', { name: 'Мэдэгдэл' }).click();
  await expect(page.getByRole('switch', { name: 'Цаг сануулах дуудлага' })).toHaveAttribute('aria-checked', 'true');
});

test('шинэ дүрэм товлогдсон бол хүчинтэй болох өдөр ба шинэ дүрмийг мэдэгдэнэ', async ({ page }) => {
  const notice = {
    effectiveFrom: '2027-01-05',
    upcoming: true,
    rules: { freeHours: 48, lockHours: 4, maxMoves: 1, noShowLimit: 3, noShowWindowDays: 90 },
    texts: ['Цаг эхлэхээс 48 ба түүнээс дээш цагийн өмнө чөлөөтэй цуцалж, сольж болно.'],
  };
  await fakeApi(page, { rules: { ...RULES, notice } });
  await page.goto('/app');
  const banner = page.getByTestId('rule-notice');
  await expect(banner).toContainText('2027.01.05-аас дүрэм өөрчлөгдөнө');
  await expect(banner).toContainText(notice.texts[0]);
});

test('товлосон дүрэм байхгүй бол мэдэгдэл харагдахгүй', async ({ page }) => {
  await fakeApi(page, { rules: { ...RULES, notice: null } });
  await page.goto('/app');
  await expect(page.getByTestId('appointment-card')).toBeVisible();
  await expect(page.getByTestId('rule-notice')).toHaveCount(0);
});

test('цаг ойрхон бол "Ресепшн рүү залгах": салбар бүрийн утас, утасгүй салбарт эмнэлгийн утас', async ({ page }) => {
  const locked = appt({
    actions: {
      cancel: 'call_reception',
      move: 'call_reception',
      freeUntil: null,
      note: 'Цаг эхлэхэд 2 цаг хүрэхгүй үлдсэн тул өөрчлөх бол ресепшн рүү залгана уу.',
    },
  });
  await fakeApi(page, { appointments: [locked] });
  await page.goto('/app');
  const card = page.getByTestId('appointment-card');
  await expect(card.getByRole('button', { name: 'Цуцлах' })).toHaveCount(0);
  await card.getByRole('button', { name: 'Ресепшн рүү залгах' }).click();
  const sheet = page.getByRole('dialog', { name: 'Ресепшн рүү залгах' });
  await expect(sheet.getByRole('link', { name: /Төв салбар/ })).toHaveAttribute('href', 'tel:77001133');
  await expect(sheet.getByRole('link', { name: /Зүүн салбар/ })).toHaveAttribute('href', 'tel:77001122');
});

test('утас огт байхгүй бол "Ресепшн рүү залгах" товч нуугдана', async ({ page }) => {
  const clinic = { ...CLINIC, phone: null, branches: [{ ...CLINIC.branches[1] }] };
  await fakeApi(page, {
    clinic,
    appointments: [appt({ actions: { cancel: 'call_reception', move: 'call_reception', freeUntil: null, note: 'x' } })],
  });
  await page.goto('/app');
  await expect(page.getByTestId('appointment-card')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ресепшн рүү залгах' })).toHaveCount(0);
});

test('Захиалга: оройтсон цуцлалт, шалтгаантай цуцлах', async ({ page }) => {
  const past = appt({
    id: 'a0',
    status: 'cancelled',
    lateCancel: true,
    startsAt: inDays(-3),
    endsAt: inDays(-3, 3),
    actions: { cancel: 'none', move: 'none', freeUntil: null, note: null },
  });
  const late = appt({
    actions: {
      cancel: 'with_reason',
      move: 'call_reception',
      freeUntil: null,
      note: 'Чөлөөтэй өөрчлөх хугацаа дууссан.',
    },
  });
  const writes: string[] = [];
  await fakeApi(page, { appointments: [past, late], writes });
  await page.goto('/app/bookings');
  await page.getByRole('tab', { name: 'Өнгөрсөн (1)' }).click();
  await expect(page.getByTestId('appointment-card')).toContainText('Оройтсон цуцлалт');
  await page.getByRole('tab', { name: 'Удахгүй (1)' }).click();
  await page.getByRole('button', { name: 'Цуцлах' }).click();
  const sheet = page.getByRole('dialog', { name: 'Цагаа цуцлах уу?' });
  await expect(sheet).toContainText('Оройтсон цуцлалт');
  await sheet.getByRole('button', { name: 'Тийм, цуцлах' }).click();
  await expect(sheet.getByRole('alert')).toHaveText('Цуцлах шалтгаанаа сонгох эсвэл бичнэ үү.');
  await sheet.getByRole('button', { name: 'Бусад' }).click();
  await sheet.getByRole('textbox').fill('Ажил гарсан');
  await sheet.getByRole('button', { name: 'Тийм, цуцлах' }).click();
  await expect(sheet).toHaveCount(0);
  expect(writes).toEqual(['POST /me/appointments/a1/cancel']);
});

test('Шинэ захиалга нэг асуултаар нэг удаа', async ({ page }) => {
  const writes: string[] = [];
  await fakeApi(page, { writes });
  await page.goto('/app');
  await page.getByRole('button', { name: 'Шинэ цаг захиалах' }).click();
  const box = page.getByTestId('new-booking');
  await expect(box.getByRole('heading', { name: 'Ямар үйлчилгээ авах вэ?' })).toBeVisible();
  await expect(box.getByRole('heading', { name: 'Аль эмчид үзүүлэх вэ?' })).toHaveCount(0);
  await box.getByRole('button', { name: /Ломбо/ }).click();
  await expect(box.getByRole('heading', { name: 'Аль эмчид үзүүлэх вэ?' })).toBeVisible();
  await box.getByRole('button', { name: 'Эмч Болд' }).click();
  await box.getByTestId('date-option').first().click();
  await box.getByTestId('time-option').first().click();
  await expect(box.getByRole('heading', { name: 'Захиалгаа шалгана уу' })).toBeVisible();
  await box.getByRole('button', { name: 'Захиалга илгээх' }).click();
  await expect(box.getByRole('status')).toContainText('Цаг баталгаажлаа');
  expect(writes).toEqual(['POST /me/appointments']);
});

test('Эмчилгээ: X-ray торонд, PDF жагсаалтад, бүтэн дэлгэцээр томруулна', async ({ page }) => {
  await fakeApi(page);
  await page.goto('/app/treatment');
  await expect(page.getByText('Ломбо эмчилгээ')).toBeVisible();
  await page.getByRole('tab', { name: 'Зураг, баримт' }).click();
  await expect(page.getByTestId('xray-grid').getByRole('button')).toHaveCount(1);
  await expect(page.getByTestId('pdf-list')).toContainText('zovlomj.pdf');
  await page.getByTestId('xray-grid').getByRole('button').click();
  const viewer = page.getByRole('dialog', { name: 'xray-16.png' });
  await expect(viewer.getByRole('img')).toHaveAttribute('src', '/fake-signed/xray.png');
  await viewer.getByRole('button', { name: 'Томруулах' }).click();
  await expect(viewer.getByTestId('zoom')).toHaveText('150%');
  await expect(viewer.getByRole('button', { name: 'Татах' })).toBeEnabled();
  await viewer.getByRole('button', { name: 'Хаах' }).click();
  await expect(page.getByRole('button', { name: 'Бүх мэдээллээ татах' })).toBeEnabled();
});

test('Төлбөр: үлдэгдэл, нэхэмжлэх, "Хэрхэн төлөх вэ?"', async ({ page }) => {
  await fakeApi(page);
  await page.goto('/app/payments');
  await expect(page.getByTestId('total-balance')).toHaveText('100,000₮');
  await expect(page.getByTestId('invoice')).toContainText('150,000₮');
  await page.getByRole('button', { name: 'Хэрхэн төлөх вэ?' }).click();
  await expect(page.getByRole('dialog', { name: 'Хэрхэн төлөх вэ?' })).toContainText('онлайн төлбөр хийх боломжгүй');
});

test('Профайл: нэр, утас, Google бүртгэл, гарах', async ({ page }) => {
  await fakeApi(page);
  await page.goto('/app/profile');
  await expect(page.getByRole('heading', { name: 'Миний профайл' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Утасны дугаар' })).toHaveValue('99110011');
  await expect(page.getByRole('textbox', { name: 'Google бүртгэл' })).toHaveValue('patient@example.com');
  await page.getByRole('button', { name: 'Гарах' }).last().click();
  // Patients sign in by phone; with SMS off the clinic is asked to turn it on. No Google button.
  await expect(page.getByTestId('sms-off-note')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Google-ээр нэвтрэх' })).toHaveCount(0);
});

test('Интернэт тасарвал "Интернэт алга", бүх өөрчлөлт хаагдана, файл харуулахгүй', async ({ page, context }) => {
  await fakeApi(page);
  await page.goto('/app');
  await expect(page.getByTestId('appointment-card')).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByTestId('offline-banner')).toContainText('Интернэт алга');
  await expect(page.getByRole('button', { name: 'Шилжүүлэх' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Цуцлах' })).toBeDisabled();
  const menu = page.getByRole('navigation', { name: 'Өвчтөний цэс' });
  await menu.getByRole('button', { name: 'Мэдэгдэл' }).click();
  await expect(page.getByRole('switch', { name: 'Цаг сануулах дуудлага' })).toBeDisabled();
  await menu.getByRole('button', { name: 'Эмчилгээ' }).click();
  await page.getByRole('tab', { name: 'Зураг, баримт' }).click();
  await expect(page.getByText('Интернэт алга. Зураг, баримтыг зөвхөн интернэттэй үед харна.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Бүх мэдээллээ татах' })).toBeDisabled();
  await context.setOffline(false);
});

test('сервер хүрэхгүй үед сүүлд хадгалсан мэдээллийг зөвхөн харуулна', async ({ page }) => {
  await fakeApi(page);
  await page.goto('/app');
  await expect(page.getByTestId('appointment-card')).toBeVisible();
  const saved = await page.evaluate(() => localStorage.getItem('offline:app:last'));
  expect(saved).toContain('Ломбо эмчилгээ');
  expect(saved).not.toContain('xray-16.png');
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.route('**/api/**', (r) => r.abort('internetdisconnected'));
  await page.reload();
  await expect(page.getByTestId('offline-banner')).toContainText('Сүүлд хадгалсан мэдээлэл');
  await expect(page.getByTestId('clinic-name')).toHaveText(CLINIC.name);
  await expect(page.getByRole('button', { name: 'Цуцлах' })).toBeDisabled();
  // A down server with a working network must not reload the page again and again.
  const navigations: string[] = [];
  page.on('framenavigated', (f) => navigations.push(f.url()));
  await page.waitForTimeout(1500);
  expect(navigations).toEqual([]);
});
