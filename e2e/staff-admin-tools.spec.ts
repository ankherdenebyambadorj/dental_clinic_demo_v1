import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { openAs, openWithEmail, PNG, rail, toast } from './support/staff';

// Step 2A admin tools on the real server and a local database. One admin flow, in order.
test.describe.configure({ mode: 'serial' });

const PATIENT = '61000000-0000-4000-8000-000000000001';
const APPOINTMENT = '71000000-0000-4000-8000-000000000091';
const VISIT = '72000000-0000-4000-8000-000000000091';
const INVOICE = '73000000-0000-4000-8000-000000000091';
const PATIENT_NAME = 'Туршилт Админ Өвчтөн';

/** A finished visit yesterday with a fully paid 300,000₮ invoice, all fake data. */
test.beforeAll(async () => {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query(
      `insert into public.patients (id, full_name, phone) values ($1, $2, '99009901') on conflict do nothing`,
      [PATIENT, PATIENT_NAME],
    );
    await client.query(
      `insert into public.appointments
         (id, branch_id, room_id, doctor_id, patient_id, service_id, starts_at, ends_at, status, source)
       values ($1, '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
               '30000000-0000-4000-8000-000000000001', $2, '40000000-0000-4000-8000-000000000002',
               date_trunc('day', now()) - interval '1 day' + interval '2 hours',
               date_trunc('day', now()) - interval '1 day' + interval '3 hours', 'done', 'staff')
       on conflict do nothing`,
      [APPOINTMENT, PATIENT],
    );
    await client.query(
      `insert into public.visits (id, appointment_id, patient_id, doctor_id, status, finished_at)
       values ($1, $2, $3, '30000000-0000-4000-8000-000000000001', 'done', now()) on conflict do nothing`,
      [VISIT, APPOINTMENT, PATIENT],
    );
    await client.query(
      `insert into public.invoices (id, patient_id, visit_id, total) values ($1, $2, $3, 300000) on conflict do nothing`,
      [INVOICE, PATIENT, VISIT],
    );
    await client.query(
      `insert into public.payments (invoice_id, amount, method, received_by)
       select $1, 300000, 'cash', '30000000-0000-4000-8000-000000000004'
       where not exists (select 1 from public.payments where invoice_id = $1)`,
      [INVOICE],
    );
  } finally {
    await client.end();
  }
});

const REAL = 'http://localhost:5175';

/** Clinic-local "YYYY-MM-DD", n days from today. */
function localDay(n: number): string {
  return new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Ulaanbaatar' });
}

/** The first Wednesday at least n days ahead: the demo branch and doctors work on Wednesdays. */
function wednesdayAfter(n: number): string {
  for (let i = n; ; i += 1) {
    const day = localDay(i);
    if (new Date(`${day}T12:00:00Z`).getUTCDay() === 3) return day;
  }
}

async function freeSlots(page: Page, day: string): Promise<unknown[]> {
  const options = await (await page.request.get(`${REAL}/api/public/booking-options`)).json();
  const doctor = options.doctors.find((d: { branchId: string }) => d.branchId === options.branches[0].id);
  const query = `branchId=${options.branches[0].id}&serviceId=${options.services[0].id}&doctorId=${doctor.id}&date=${day}`;
  const res = await page.request.get(`${REAL}/api/public/free-slots?${query}`);
  expect(res.status()).toBe(200);
  return (await res.json()).slots;
}

/** Takes one refusal the test expects out of the collected errors (the response and its console line). */
function dropExpected(errors: string[], response: string): void {
  for (const entry of [response, 'Failed to load resource: the server responded with a status of 400 (Bad Request)']) {
    const at = errors.indexOf(entry);
    expect(at, entry).toBeGreaterThanOrEqual(0);
    errors.splice(at, 1);
  }
}

async function profileTab(page: Page, tab: string): Promise<void> {
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tab', { name: tab }).click();
}

async function openPatient(page: Page): Promise<void> {
  await rail(page).getByRole('button', { name: 'Өвчтөн' }).click();
  await page.getByTestId('patient-row').filter({ hasText: PATIENT_NAME }).click();
}

test('самбар: өмнөх хугацаатай харьцуулалт, эмч тус бүрийн орлого, цуцлалтын шалтгаан', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await page.getByRole('tab', { name: 'Сар' }).click();
  await expect(page.getByTestId('stat-revenue')).toContainText('₮');
  await expect(page.getByTestId('revenue-by-doctor')).toContainText('Демо Эмч Болд');
  const cancels = page.getByTestId('cancellation-card');
  await expect(cancels).toContainText('Туршилт');
  await expect(cancels.getByRole('button', { name: 'Дараах сар' })).toBeDisabled();
  await cancels.getByRole('button', { name: 'Өмнөх сар' }).click();
  await cancels.getByRole('button', { name: 'Дараах сар' }).click();
  await expect(cancels).toContainText('Туршилт');
  expect(errors).toEqual([]);
});

test('үнийн түүх, материалын өртөг ба ашиг, багцаар нэхэмжлэх', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await profileTab(page, 'Эмнэлэг');

  // A new service, then a price change: the history shows old → new and who.
  const services = page.getByTestId('services-card');
  await services.getByRole('button', { name: '+ Үйлчилгээ' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Үйлчилгээний нэр' }).fill('Туршилтын цэвэрлэгээ');
  await dialog.getByRole('textbox', { name: 'Үнэ' }).fill('10000');
  await dialog.getByRole('button', { name: '+ Материал' }).click();
  await dialog.getByRole('combobox', { name: 'Материал' }).selectOption({ index: 1 });
  await dialog.getByRole('textbox', { name: 'Тоо' }).fill('2');
  await dialog.getByRole('button', { name: 'Хадгалах' }).click();
  await toast(page, 'Хадгаллаа');
  const row = services.locator('li').filter({ hasText: 'Туршилтын цэвэрлэгээ' });
  await row.getByRole('button', { name: 'Засах' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Үнэ' }).fill('12000');
  await page.getByRole('dialog').getByRole('button', { name: 'Хадгалах' }).click();
  await toast(page, 'Хадгаллаа');
  await row.getByRole('button', { name: 'Үнийн түүх' }).click();
  await expect(page.getByTestId('price-history')).toContainText('10,000₮ → 12,000₮');
  await page.getByRole('button', { name: 'Хаах', exact: true }).click();

  // Supplier and unit cost on the first material: the service margin follows.
  const materials = page.getByTestId('materials-card');
  await materials.getByRole('button', { name: 'Засах' }).first().click();
  await page.getByRole('textbox', { name: 'Нийлүүлэгч' }).fill('Туршилтын нийлүүлэгч ХХК');
  await page.getByRole('textbox', { name: 'Нэгжийн өртөг' }).fill('1500');
  await page.getByRole('dialog').getByRole('button', { name: 'Хадгалах' }).click();
  await toast(page, 'Хадгаллаа');
  await expect(materials).toContainText('Туршилтын нийлүүлэгч ХХК · нэгж 1,500₮');
  await page.reload();
  await expect(row.getByTestId('service-margin')).toContainText('материал 3,000₮ · ашиг 9,000₮');

  // A bundle of two services at one price.
  const bundles = page.getByTestId('bundles-card');
  await bundles.getByRole('button', { name: '+ Багц' }).click();
  const bundleDialog = page.getByRole('dialog');
  await bundleDialog.getByRole('textbox', { name: 'Багцын нэр' }).fill('Туршилтын багц');
  await bundleDialog.getByRole('textbox', { name: 'Багцын үнэ' }).fill('20000');
  await bundleDialog.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(bundleDialog.getByRole('alert')).toContainText('дор хаяж 2');
  dropExpected(errors, '400 /api/bundles');
  const chips = bundleDialog.getByRole('group', { name: 'Багцын үйлчилгээ' }).getByRole('button');
  await chips.nth(0).click();
  await chips.nth(1).click();
  await bundleDialog.getByRole('button', { name: 'Хадгалах' }).click();
  await toast(page, 'Хадгаллаа');
  await expect(bundles.getByTestId('bundle-row').filter({ hasText: 'Туршилтын багц' })).toContainText('20,000₮');

  // Reception-side action: bill a patient for the bundle as one invoice.
  await openPatient(page);
  await page.getByRole('button', { name: 'Багцаар нэхэмжлэх' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '20,000₮' }).click();
  await toast(page, 'Туршилтын багц: нэхэмжлэх үүслээ');
  await expect(page.getByTestId('invoice-detail')).toContainText('20,000₮');
  expect(errors).toEqual([]);
});

test('их дүнтэй буцаалтыг өөр админ батална; өөрийнхөө хүсэлтийг батлах боломжгүй', async ({ browser, page }) => {
  const errors = await openAs(page, 'admin');
  await profileTab(page, 'Тохиргоо');
  const rule = page.getByTestId('refund-approval-card');
  await rule.getByRole('switch', { name: 'Их дүнтэй буцаалтыг өөр админ батална' }).click();
  await rule.getByRole('textbox', { name: 'Батламж шаардах дүн' }).fill('100000');
  await rule.getByRole('button', { name: 'Хадгалах' }).click();
  await toast(page, 'Хадгаллаа');

  // Refund 150,000₮ of the paid 300,000₮: it becomes a request.
  await rail(page).getByRole('button', { name: 'Төлбөр' }).click();
  await page.getByRole('tab', { name: 'Бүгд' }).click();
  await page.getByTestId('invoice-row').filter({ hasText: PATIENT_NAME }).filter({ hasText: '300,000₮' }).click();
  await page.getByRole('button', { name: 'Буцаалт хийх' }).click();
  await page.getByRole('textbox', { name: 'Буцаах дүн' }).fill('150000');
  await page.getByRole('textbox', { name: 'Буцаалтын шалтгаан' }).fill('Туршилтын их буцаалт');
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  await page.getByRole('button', { name: 'Тийм, буцаах' }).click();
  await toast(page, 'Хоёр дахь админы батламж хүлээж байна');

  await rail(page).getByRole('button', { name: 'Төлбөр' }).click();
  await page.getByRole('tab', { name: 'Буцаалтын хүсэлт' }).click();
  const request = page.getByTestId('refund-request').filter({ hasText: PATIENT_NAME }).first();
  await expect(request).toContainText('Хүлээгдэж буй');
  await expect(request.getByRole('button', { name: 'Зөвшөөрөх' })).toBeDisabled();

  // A second admin is invited, signs in and approves.
  await profileTab(page, 'Эмч нар');
  await page.getByRole('button', { name: '+ Урих' }).click();
  await page.getByRole('textbox', { name: 'Google и-мэйл' }).fill('e2e.admin2@example.com');
  await page.getByRole('textbox', { name: 'Урих хүний нэр' }).fill('Туршилт Админ Хоёр');
  await page.getByRole('combobox', { name: 'Урих үүрэг' }).selectOption('admin');
  await page.getByRole('dialog').getByRole('button', { name: 'Урих' }).click();
  await toast(page, /Урилга бүртгэлээ/);

  const second = await browser.newPage();
  const secondErrors = await openWithEmail(second, 'e2e.admin2@example.com');
  await rail(second).getByRole('button', { name: 'Төлбөр' }).click();
  await second.getByRole('tab', { name: 'Буцаалтын хүсэлт' }).click();
  const theirs = second.getByTestId('refund-request').filter({ hasText: PATIENT_NAME }).first();
  await theirs.getByRole('button', { name: 'Зөвшөөрөх' }).click();
  await toast(second, 'Буцаалтыг зөвшөөрч бүртгэлээ');
  await expect(theirs).toContainText('Зөвшөөрсөн');
  expect(secondErrors).toEqual([]);
  await second.close();

  // Switch the optional rule off again so other tests refund without a second admin.
  await profileTab(page, 'Тохиргоо');
  await rule.getByRole('switch', { name: 'Их дүнтэй буцаалтыг өөр админ батална' }).click();
  await rule.getByRole('button', { name: 'Хадгалах' }).click();
  await toast(page, 'Хадгаллаа');
  expect(errors).toEqual([]);
});

test('ажлаас гарсан ажилтны эрх шууд хаагдана, түүх үлдэнэ', async ({ browser, page }) => {
  const errors = await openAs(page, 'admin');
  await profileTab(page, 'Эмч нар');
  await page.getByRole('button', { name: '+ Урих' }).click();
  await page.getByRole('textbox', { name: 'Google и-мэйл' }).fill('e2e.leaver@example.com');
  await page.getByRole('textbox', { name: 'Урих хүний нэр' }).fill('Туршилт Гарах Эмч');
  await page.getByRole('dialog').getByRole('button', { name: 'Урих' }).click();
  await toast(page, /Урилга бүртгэлээ/);

  const leaver = await browser.newPage();
  await openWithEmail(leaver, 'e2e.leaver@example.com');
  // While still employed the same sign-in works.
  const allowed = await leaver.request.get(`${REAL}/api/services`, {
    headers: { authorization: 'Bearer dev:e2e.leaver@example.com' },
  });
  expect(allowed.status()).toBe(200);
  await page.reload();
  const row = page.getByTestId('team-row').filter({ hasText: 'Туршилт Гарах Эмч' });
  await row.getByRole('button', { name: 'Ажлаас гарсан' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Эрхийг хаах' }).click();
  await toast(page, 'Эрхийг хаалаа');
  await expect(row).toContainText('Ажлаас гарсан');
  await expect(row.getByRole('button', { name: 'Ажлаас гарсан' })).toHaveCount(0);

  // The next request with their sign-in is refused at once.
  const headers = { authorization: 'Bearer dev:e2e.leaver@example.com' };
  const refused = await leaver.request.get(`${REAL}/api/services`, { headers });
  expect(refused.status()).toBe(403);
  expect((await refused.json()).code).toBe('not_staff');
  await leaver.close();
  expect(errors).toEqual([]);
});

test('сошиал хаяг, ажлын цаг вэб сайтад; амралтын өдөр; огноотой дүрэм; аудит', async ({ browser, page }) => {
  const errors = await openAs(page, 'admin');
  await profileTab(page, 'Эмнэлэг');

  const social = page.getByTestId('social-hours-card');
  await social.getByRole('textbox', { name: 'Facebook хаяг' }).fill('http://bad.example');
  await social.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(social.getByRole('alert')).toContainText('https://');
  await social.getByRole('textbox', { name: 'Facebook хаяг' }).fill('https://facebook.example/e2e-clinic');
  await social.getByRole('button', { name: 'Хадгалах' }).click();
  await toast(page, /Хадгаллаа/);
  // The 400 above was the expected refusal of a non-https link.
  dropExpected(errors, '400 /api/settings');

  const holidays = page.getByTestId('holidays-card');
  const day = wednesdayAfter(45);
  expect((await freeSlots(page, day)).length).toBeGreaterThan(0);
  await holidays.getByRole('textbox', { name: 'Амралтын өдөр сонгох' }).fill(day);
  await holidays.getByRole('textbox', { name: 'Амралтын өдрийн нэр' }).fill('Туршилтын баяр');
  await holidays.getByRole('button', { name: 'Бүх эмч, салбарыг хаах' }).click();
  await toast(page, /Амралтын өдөр нэмлээ/);
  const holiday = holidays.getByTestId('holiday-row').filter({ hasText: 'Туршилтын баяр' });
  await expect(holiday).toContainText(day.replaceAll('-', '.'));
  // Online booking offers no time that day.
  expect(await freeSlots(page, day)).toEqual([]);
  await holiday.getByRole('button', { name: 'Хасах' }).click();
  await toast(page, 'Амралтын өдрийг хаслаа');

  await profileTab(page, 'Тохиргоо');
  const rules = page.getByTestId('rule-changes-card');
  await rules.getByRole('button', { name: '+ Шинэ дүрэм товлох' }).click();
  await rules.getByRole('textbox', { name: 'Хүчинтэй болох огноо' }).fill(localDay(10));
  await rules.getByRole('textbox', { name: 'Чөлөөтэй цуцлах (цаг)' }).fill('48');
  await rules.getByRole('button', { name: 'Товлох' }).click();
  await toast(page, 'Шинэ дүрмийг товлолоо');
  const change = rules.getByTestId('rule-change').first();
  await expect(change).toContainText('Хүлээгдэж буй');
  await change.getByRole('button', { name: 'Цуцлах' }).click();
  await toast(page, 'Товлосон дүрмийг цуцаллаа');
  await expect(change).toContainText('Цуцалсан');

  await profileTab(page, 'Аудит');
  const audit = page.getByTestId('audit-card');
  await expect(audit.getByTestId('audit-row').first()).toBeVisible();
  await audit.getByRole('button', { name: 'Чухал' }).click();
  await expect(audit.getByTestId('audit-row').first()).toHaveAttribute('data-important', '1');
  await expect(audit).toContainText('Тохиргоо: өөрчилсөн');
  expect(errors).toEqual([]);

  // A visitor's browser (nothing cached) sees the saved link in the website footer.
  const visitor = await browser.newPage();
  await visitor.goto(`${REAL}/contact`);
  await expect(visitor.locator('footer').getByRole('link', { name: 'Facebook' })).toHaveAttribute(
    'href',
    'https://facebook.example/e2e-clinic',
  );
  await visitor.close();
});

test('нэг үзлэгийн бүх файлыг нэг товчоор нээнэ', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await openPatient(page);
  await page.getByRole('tab', { name: 'Зураг, баримт' }).click();
  const files = page.getByTestId('patient-files');
  await files.getByRole('combobox', { name: 'Файлыг үзлэгт холбох' }).selectOption({ index: 1 });
  await files.getByLabel('Файл сонгох').setInputFiles({ name: 'xray-1.png', mimeType: 'image/png', buffer: PNG });
  await toast(page, /Файл нэмлээ/);
  await files.getByLabel('Файл сонгох').setInputFiles({ name: 'xray-2.png', mimeType: 'image/png', buffer: PNG });
  await expect(files).toContainText('2 файл');
  await files.getByRole('button', { name: 'Бүгдийг нээх' }).click();
  await expect(page.getByTestId('visit-files').locator('img')).toHaveCount(2);
  expect(errors).toEqual([]);
});

const MODES = [
  { width: 1440, height: 900, scheme: 'light' },
  { width: 1440, height: 900, scheme: 'dark' },
  { width: 390, height: 844, scheme: 'light' },
  { width: 390, height: 844, scheme: 'dark' },
] as const;

/** New admin screens, and the buttons on them that open something. */
const SCREENS: { name: string; open: (page: Page) => Promise<void>; dialogs: string[] }[] = [
  {
    name: 'dashboard',
    open: async (page) => {
      await rail(page).getByRole('button', { name: 'Нүүр' }).click();
      await page.getByRole('tab', { name: 'Сар' }).click();
      await expect(page.getByTestId('cancellation-card')).toContainText('Нийт');
    },
    dialogs: [],
  },
  {
    name: 'refund-requests',
    open: async (page) => {
      await rail(page).getByRole('button', { name: 'Төлбөр' }).click();
      await page.getByRole('tab', { name: 'Буцаалтын хүсэлт' }).click();
      await expect(page.getByTestId('refund-request').first()).toBeVisible();
    },
    dialogs: [],
  },
  {
    name: 'clinic',
    open: async (page) => {
      await profileTab(page, 'Эмнэлэг');
      await expect(page.getByTestId('holidays-card')).toBeVisible();
    },
    dialogs: ['Үнийн түүх', '+ Багц'],
  },
  {
    name: 'settings',
    open: async (page) => {
      await profileTab(page, 'Тохиргоо');
      await expect(page.getByTestId('rule-changes-card')).toBeVisible();
    },
    dialogs: [],
  },
  {
    name: 'team',
    open: async (page) => {
      await profileTab(page, 'Эмч нар');
      await expect(page.getByTestId('team-row').first()).toBeVisible();
    },
    dialogs: ['Ажлаас гарсан'],
  },
  {
    name: 'audit',
    open: async (page) => {
      await profileTab(page, 'Аудит');
      await expect(page.getByTestId('audit-row').first()).toBeVisible();
    },
    dialogs: [],
  },
  {
    name: 'patient-files',
    open: async (page) => {
      await openPatient(page);
      await page.getByRole('tab', { name: 'Зураг, баримт' }).click();
      await expect(page.getByRole('button', { name: 'Бүгдийг нээх' })).toBeVisible();
    },
    dialogs: ['Бүгдийг нээх', 'Багцаар нэхэмжлэх'],
  },
];

for (const mode of MODES) {
  test(`${mode.width}px, ${mode.scheme === 'dark' ? 'харанхуй' : 'цайвар'}: шинэ админ дэлгэц, цонх алдаагүй`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: mode.width, height: mode.height },
      colorScheme: mode.scheme,
    });
    const page = await context.newPage();
    const errors = await openAs(page, 'admin');
    for (const screen of SCREENS) {
      await screen.open(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${screen.name}: хэвтээ гүйлгэх`).toBeLessThanOrEqual(0);
      if (process.env.SCREENSHOTS) {
        await page.screenshot({
          path: `docs/screenshots/2a/${screen.name}-${mode.width}-${mode.scheme}.jpg`,
          fullPage: true,
          quality: 70,
        });
      }
      for (const label of screen.dialogs) {
        await page.getByRole('button', { name: label, exact: true }).first().click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.getByRole('dialog').getByRole('button', { name: 'Хаах', exact: true }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }
    }
    expect(errors).toEqual([]);
    await context.close();
  });
}
