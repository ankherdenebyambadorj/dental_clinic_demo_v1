import { createHash } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { openAs, rail } from './support/staff';

// Step 3C: SMS reminders and web push on the real server (fake SMS and push) and a local database.
test.describe.configure({ mode: 'serial' });

const REAL = 'http://localhost:5175';
const PATIENT = { id: '60000000-0000-4000-8000-0000000003c1', name: 'Туршилт Мэдэгдэл', phone: '99003301' };
const PATIENT_EMAIL = 'e2e.push.patient@example.com';
/** Round 2, change 8: signs in to /app by phone and SMS code. */
const PHONE_PATIENT = { id: '60000000-0000-4000-8000-0000000003c2', name: 'Туршилт Утас', phone: '99003302' };
const ENDPOINT = 'https://push.example.com/e2e-3c';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

/** The development sign-in's user id for an e-mail (server/auth/verifier.ts). */
function devUserId(email: string): string {
  const h = createHash('sha256').update(email).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function sql<T = Record<string, unknown>>(text: string, values: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(text, values)).rows as T[];
  } finally {
    await client.end();
  }
}

test.beforeAll(async () => {
  await sql(`insert into public.patients (id, full_name, phone) values ($1, $2, $3) on conflict (id) do nothing`, [
    PATIENT.id,
    PATIENT.name,
    PATIENT.phone,
  ]);
  await sql(`insert into public.patients (id, full_name, phone) values ($1, $2, $3) on conflict (id) do nothing`, [
    PHONE_PATIENT.id,
    PHONE_PATIENT.name,
    PHONE_PATIENT.phone,
  ]);
  await sql(
    `insert into public.patient_accounts (auth_user_id, email, phone, full_name, status, patient_id)
     values ($1, $2, $3, $4, 'linked', $5) on conflict (auth_user_id) do nothing`,
    [devUserId(PATIENT_EMAIL), PATIENT_EMAIL, PATIENT.phone, PATIENT.name, PATIENT.id],
  );
});

test.afterAll(async () => {
  // Other specs share this database: both go back to their default (off).
  await sql(`update public.settings set sms_enabled = false, push_enabled = false`);
});

const clinicTab = async (page: Page) => {
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tablist', { name: 'Профайл хэсгүүд' }).getByRole('tab', { name: 'Эмнэлэг' }).click();
};

test('унтраалттай үед /app-д мэдэгдлийн хэсэг харагдахгүй', async ({ browser }) => {
  const { page, errors } = await appPage(browser);
  await page.goto(`${REAL}/app/profile`);
  await expect(page.getByText('Google бүртгэл')).toBeVisible();
  await expect(page.getByTestId('notifications')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('админ SMS, аппын мэдэгдлийг асааж, загвар, илгээх цагийг тохируулна; буруу цагийг татгалзана', async ({
  page,
}) => {
  const errors = await openAs(page, 'admin');
  await clinicTab(page);
  const card = page.getByTestId('external-services');
  await card.getByRole('switch', { name: 'SMS сануулга' }).click();
  await expect(page.getByTestId('toast').first()).toContainText('Хадгаллаа');
  await expect(card.getByTestId('sms-sign-in-note')).toContainText('SMS кодоор нэвтэрнэ');
  await card.getByRole('switch', { name: 'Аппын мэдэгдэл (/app)' }).click();
  const setup = card.getByTestId('reminders-setup');
  await expect(setup.getByLabel('Мэдэгдлийн хугацаа (минут)')).toBeVisible();
  await setup.getByLabel('SMS-ийн загвар').fill('{нэр}, таны цаг {огноо} {цаг}. {эмнэлэг} {утас}');
  await expect(setup.getByTestId('sms-preview')).toContainText('Болд, таны цаг 2026.12.15 10:00.');
  await setup.getByLabel('Мэдэгдлийн хугацаа (минут)').fill('5');
  await setup.getByRole('button', { name: 'Сануулгын тохиргоо хадгалах' }).click();
  await expect(card.getByRole('alert')).toContainText('15-1440');
  await setup.getByLabel('Мэдэгдлийн хугацаа (минут)').fill('120');
  await setup.getByLabel('Нэг SMS хэсгийн үнэ').fill('35');
  // Read the database only after the server has answered the save.
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/settings') && r.request().method() === 'PATCH');
  await setup.getByRole('button', { name: 'Сануулгын тохиргоо хадгалах' }).click();
  expect((await saved).status()).toBe(200);
  await expect(card.getByRole('alert')).toHaveCount(0);
  await expect(setup.getByTestId('sms-summary')).toContainText('0 SMS');
  const [row] = await sql<{ sms_template: string; sms_price: number; push_lead_minutes: number }>(
    'select sms_template, sms_price, push_lead_minutes from public.settings',
  );
  expect(row).toMatchObject({ sms_price: 35, push_lead_minutes: 120 });
  expect(row.sms_template).toContain('{нэр}, таны цаг');
  // Only the expected refusal: a lead time below 15 minutes.
  expect(errors).toEqual([
    '400 /api/settings',
    'Failed to load resource: the server responded with a status of 400 (Bad Request)',
  ]);
});

test('ресепшн өвчтөний картаас SMS сануулгыг унтрааж, асаана', async ({ page }) => {
  const errors = await openAs(page, 'reception');
  await page.goto(`${REAL}/staff#/patients/all/${PATIENT.id}`);
  const sms = page.getByTestId('patient-record').getByRole('switch', { name: 'SMS сануулга авна' });
  await expect(sms).toHaveAttribute('aria-checked', 'true');
  await sms.click();
  await expect(sms).toHaveAttribute('aria-checked', 'false');
  expect(
    (await sql<{ sms_opt_out: boolean }>('select sms_opt_out from public.patients where id = $1', [PATIENT.id]))[0],
  ).toMatchObject({ sms_opt_out: true });
  if (process.env.SCREENSHOTS) await page.screenshot({ path: 'docs/screenshots/3c/patient-sms-1440.jpg', quality: 70 });
  await sms.click();
  await expect(sms).toHaveAttribute('aria-checked', 'true');
  expect(errors).toEqual([]);
});

test('өвчтөн /app-аас SMS-ээс татгалзаж, мэдэгдэл авахаар бүртгүүлнэ', async ({ browser }) => {
  const { page, errors } = await appPage(browser, { fakePush: true });
  await page.goto(`${REAL}/app/profile`);
  const card = page.getByTestId('notifications');
  const sms = card.getByRole('switch', { name: 'Өмнөх өдөр нь SMS сануулга авах' });
  await expect(sms).toHaveAttribute('aria-checked', 'true');
  await sms.click();
  await expect(sms).toHaveAttribute('aria-checked', 'false');
  await expect(card.getByTestId('push')).toHaveAttribute('data-state', 'off');
  await card.getByRole('button', { name: 'Мэдэгдэл авах' }).click();
  await expect(card.getByTestId('push')).toHaveAttribute('data-state', 'on');
  await expect(card).toContainText('Цаг ойртоход мэдэгдэл ирнэ.');
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: 'docs/screenshots/3c/app-notifications-390.jpg', quality: 70, fullPage: true });
  const subs = await sql<{ revoked_at: Date | null }>(
    'select revoked_at from public.push_subscriptions where endpoint = $1',
    [ENDPOINT],
  );
  expect(subs).toEqual([{ revoked_at: null }]);
  await card.getByRole('button', { name: 'Мэдэгдэл унтраах' }).click();
  await expect(card.getByTestId('push')).toHaveAttribute('data-state', 'off');
  const [after] = await sql<{ revoked_at: Date | null }>(
    'select revoked_at from public.push_subscriptions where endpoint = $1',
    [ENDPOINT],
  );
  expect(after.revoked_at).not.toBeNull();
  await sms.click();
  expect(errors).toEqual([]);
});

test('iPhone дээр суулгаагүй бол эхлээд апп суулгахыг санал болгоно', async ({ browser }) => {
  const { page, errors } = await appPage(browser, { userAgent: IPHONE });
  await page.goto(`${REAL}/app/profile`);
  const push = page.getByTestId('push');
  await expect(push).toHaveAttribute('data-state', 'install');
  await expect(push).toContainText('iPhone дээр мэдэгдэл авахын тулд');
  await push.getByRole('button', { name: 'Апп суулгах заавар' }).click();
  await expect(page.getByRole('dialog')).toContainText('Нүүр дэлгэцэд нэмэх');
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: 'docs/screenshots/3c/app-iphone-install-390.jpg', quality: 70 });
  expect(errors).toEqual([]);
});

const MODES = [
  { width: 1440, height: 900, scheme: 'light' },
  { width: 1440, height: 900, scheme: 'dark' },
  { width: 390, height: 844, scheme: 'light' },
  { width: 390, height: 844, scheme: 'dark' },
] as const;

for (const mode of MODES) {
  test(`${mode.width}px, ${mode.scheme === 'dark' ? 'харанхуй' : 'цайвар'}: сануулгын тохиргоо алдаагүй`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: mode.width, height: mode.height },
      colorScheme: mode.scheme,
    });
    const page = await context.newPage();
    const errors = await openAs(page, 'admin');
    await clinicTab(page);
    const card = page.getByTestId('external-services');
    await card.scrollIntoViewIfNeeded();
    await expect(card.getByTestId('sms-summary')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, 'хэвтээ гүйлгэх').toBeLessThanOrEqual(0);
    if (process.env.SCREENSHOTS) {
      await card.screenshot({
        path: `docs/screenshots/3c/external-services-${mode.width}-${mode.scheme}.jpg`,
        quality: 70,
        animations: 'disabled',
      });
    }
    expect(errors).toEqual([]);
    await context.close();
  });
}

async function appPage(browser: Browser, options: { userAgent?: string; fakePush?: boolean } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: options.userAgent });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.addInitScript((e) => localStorage.setItem('dev-auth-email', e), PATIENT_EMAIL);
  await page.addInitScript(() => localStorage.setItem('app-install-guide-seen', '1'));
  // The test browser cannot reach a real push service: stand in for the browser's push API.
  if (options.fakePush) await page.addInitScript(fakePushApi, ENDPOINT);
  return { page, errors };
}

function fakePushApi(endpoint: string) {
  let current: PushSubscription | null = null;
  const subscription = {
    endpoint,
    toJSON: () => ({ endpoint, keys: { p256dh: 'BPubKeyFakeE2E3c', auth: 'authFakeE2E3c' } }),
    unsubscribe: async () => ((current = null), true),
  } as unknown as PushSubscription;
  const registration = {
    pushManager: {
      getSubscription: async () => current,
      subscribe: async () => (current = subscription),
    },
  } as unknown as ServiceWorkerRegistration;
  Object.defineProperty(Notification, 'permission', { get: () => 'default' });
  Notification.requestPermission = async () => 'granted';
  navigator.serviceWorker.getRegistration = async () => registration;
  navigator.serviceWorker.register = async () => registration;
  Object.defineProperty(navigator.serviceWorker, 'ready', { get: () => Promise.resolve(registration) });
}

test('SMS асаалттай үед өвчтөн бүртгэлтэй утас, SMS кодоор /app-д нэвтэрнэ', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.addInitScript(() => localStorage.setItem('app-install-guide-seen', '1'));
  await page.goto(`${REAL}/app`);
  const form = page.getByTestId('phone-sign-in');
  await expect(page.getByRole('button', { name: 'Google-ээр нэвтрэх' })).toHaveCount(0);
  await form.getByRole('textbox', { name: 'Утасны дугаар' }).fill(PHONE_PATIENT.phone);
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: 'docs/screenshots/r2f/phone-sign-in-390.jpg', quality: 70 });
  await form.getByRole('button', { name: 'Код авах' }).click();
  const screen = page.getByTestId('phone-code');
  await expect(screen.getByRole('status')).toContainText('SMS код илгээлээ');
  // The fake SMS gateway keeps the code on the server: give the sent code a known value instead.
  const code = '246810';
  const hash = createHash('sha256').update(`sms:${PHONE_PATIENT.id}:${code}`).digest('hex');
  const updated = await sql(
    `update public.patient_link_codes set code_hash = $1
      where patient_id = $2 and kind = 'sms' and used_at is null and expires_at > now() returning id`,
    [hash, PHONE_PATIENT.id],
  );
  expect(updated).toHaveLength(1);
  await screen.getByRole('textbox', { name: 'SMS код' }).fill(code);
  if (process.env.SCREENSHOTS) await page.screenshot({ path: 'docs/screenshots/r2f/phone-code-390.jpg', quality: 70 });
  await screen.getByRole('button', { name: 'Нэвтрэх' }).click();
  // Signed in: the Canva "Миний цагууд" page with the patient's own name.
  await expect(page.getByRole('heading', { name: 'Миний цагууд' })).toBeVisible();
  await expect(page.locator('body')).toContainText(PHONE_PATIENT.name);
  const [log] = await sql<{ kind: string; appointment_id: string | null }>(
    'select kind, appointment_id from public.sms_log where patient_id = $1',
    [PHONE_PATIENT.id],
  );
  expect(log).toEqual({ kind: 'sign_in_code', appointment_id: null });
  expect(errors).toEqual([]);
  await context.close();
});
