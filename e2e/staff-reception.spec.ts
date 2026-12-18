import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { openAs, PNG, rail, toast } from './support/staff';

// Step 2B reception tools on the real server and a local database, all fake data.
test.describe.configure({ mode: 'serial' });

const REAL = 'http://localhost:5175';
const LATE = 'Туршилт Хоцорсон';
const WAITING = 'Туршилт Хүлээж';
const CALL = 'Туршилт Залгах';

/**
 * Today, for doctor 3 in room 201 (nobody else books them): one patient 30 minutes late, one who
 * arrived 12 minutes ago, and one due in 20 minutes (outside the default 10-minute call lead, so
 * other tests' call lists stay as they were).
 */
test.beforeAll(async () => {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    const people = [
      ['62000000-0000-4000-8000-000000000001', LATE, '99009911'],
      ['62000000-0000-4000-8000-000000000002', WAITING, '99009922'],
      ['62000000-0000-4000-8000-000000000003', CALL, '99009933'],
    ];
    for (const [id, name, phone] of people) {
      await client.query(
        `insert into public.patients (id, full_name, phone) values ($1, $2, $3) on conflict do nothing`,
        [id, name, phone],
      );
    }
    const day = `date_trunc('day', now() at time zone 'Asia/Ulaanbaatar') at time zone 'Asia/Ulaanbaatar'`;
    const rows: [string, string, string, string, string][] = [
      [
        '74000000-0000-4000-8000-000000000001',
        people[0][0],
        `greatest(${day}, now() - interval '30 minutes')`,
        'confirmed',
        'null',
      ],
      [
        '74000000-0000-4000-8000-000000000002',
        people[1][0],
        `greatest(${day}, now() - interval '30 minutes') + interval '20 minutes'`,
        'arrived',
        `now() - interval '12 minutes'`,
      ],
      ['74000000-0000-4000-8000-000000000003', people[2][0], `now() + interval '20 minutes'`, 'confirmed', 'null'],
    ];
    for (const [id, patient, start, status, arrived] of rows) {
      await client.query(
        `insert into public.appointments
           (id, branch_id, room_id, doctor_id, patient_id, service_id, starts_at, ends_at, status, source, arrived_at)
         values ($1, '10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003',
                 '30000000-0000-4000-8000-000000000003', $2, '40000000-0000-4000-8000-000000000001',
                 ${start}, ${start} + interval '15 minutes', $3, 'staff', ${arrived})
         on conflict do nothing`,
        [id, patient, status],
      );
    }
  } finally {
    await client.end();
  }
});

/**
 * Removes a refusal the test expects (its responses and console lines) from the collected errors.
 * React's development mode loads a page's data twice, so there may be two of each.
 */
function dropExpected(errors: string[], response: RegExp, consoleLine: string): void {
  const expected = (e: string) => response.test(e) || e === consoleLine;
  expect(errors.filter((e) => response.test(e)).length, String(response)).toBeGreaterThan(0);
  expect(errors.filter((e) => e === consoleLine).length, consoleLine).toBeGreaterThan(0);
  errors.splice(0, errors.length, ...errors.filter((e) => !expected(e)));
}

async function openPatient(page: Page, name: string): Promise<void> {
  await rail(page).getByRole('button', { name: 'Өвчтөн' }).click();
  await page.getByRole('tab', { name: 'Бүгд' }).click();
  await page.getByTestId('patient-row').filter({ hasText: name }).click();
}

test('хоцорсон өвчтөн улаан, ирсэн өвчтөний хүлээсэн минут', async ({ page }) => {
  const errors = await openAs(page, 'reception');
  await page.getByRole('tab', { name: 'Хүлээлгэ' }).click();
  await expect(page.getByTestId('today-item').filter({ hasText: WAITING }).getByTestId('wait-label')).toHaveText(
    /1[12] мин хүлээж байна/,
  );
  await page.getByRole('tab', { name: '101' }).click();
  const late = page.getByTestId('today-item').filter({ hasText: LATE });
  await expect(late).toHaveAttribute('data-late', 'true');
  await expect(late.getByTestId('wait-label')).toContainText('мин хоцорч байна');
  expect(errors).toEqual([]);
});

test('залгах сануулгын үр дүнг нэг товчоор: ирнэ', async ({ page }) => {
  const errors = await openAs(page, 'reception');
  const calls = page.getByTestId('call-reminders');
  await calls.getByRole('button', { name: '30 мин' }).click();
  const item = calls.getByTestId('call-item').filter({ hasText: CALL });
  await expect(item.getByRole('button', { name: 'Утас аваагүй' })).toBeVisible();
  await expect(item.getByRole('button', { name: 'Цуцална' })).toBeVisible();
  await item.getByRole('button', { name: 'Ирнэ' }).click();
  await toast(page, 'Ирнэ гэж баталгаажууллаа');
  await expect(item).toHaveCount(0);
  await page.getByRole('tab', { name: '101' }).click();
  await expect(page.getByTestId('today-item').filter({ hasText: CALL })).toContainText('Утсаар: ирнэ');
  expect(errors).toEqual([]);
});

test('шинэ захиалгад өмнөх эмч, үйлчилгээг эхэнд санал болгоно', async ({ page }) => {
  const errors = await openAs(page, 'reception');
  await rail(page).getByRole('button', { name: 'Захиалга' }).click();
  await page.getByRole('button', { name: '+ Шинэ захиалга' }).click();
  const wizard = page.getByRole('dialog');
  await wizard.getByRole('textbox', { name: 'Өвчтөн хайх' }).fill('Бат-Эрдэнэ');
  await wizard.getByRole('button', { name: /Демо Бат-Эрдэнэ/ }).click();
  const repeat = wizard.getByTestId('repeat-last');
  await expect(repeat).toContainText('Шүдний ломбо · Демо Эмч Болд');
  await expect(wizard.getByRole('button').nth(2)).toContainText('(өмнөх)');
  await repeat.click();
  await expect(page.getByTestId('wizard-day')).toBeVisible();
  expect(errors).toEqual([]);
});

test('ижил нэртэй өвчтөнийг бүртгэхээс өмнө сэрэмжлүүлж, байгааг нь сонгуулна', async ({ page }) => {
  const errors = await openAs(page, 'reception');
  await rail(page).getByRole('button', { name: 'Өвчтөн' }).click();
  await page.getByRole('button', { name: '+ Өвчтөн нэмэх' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Овог нэр' }).fill('демо  ганзориг');
  await dialog.getByRole('textbox', { name: 'Утас' }).fill('77112233');
  await dialog.getByRole('button', { name: 'Хадгалах' }).click();
  const warning = dialog.getByTestId('duplicate-warning');
  await expect(warning).toContainText('Демо Ганзориг');
  await expect(warning.getByRole('button', { name: 'Шинэ өвчтөн гэж хадгалах' })).toBeVisible();
  await warning.getByRole('button', { name: 'Энэ мөн' }).click();
  await expect(page.getByTestId('patient-record')).toContainText('Демо Ганзориг');
  expect(errors).toEqual([]);
});

test('⚠️ захиалгын тоо цэс болон хөтчийн гарчигт; хүсэлтийн таб байхгүй; дуут дохиог унтраана', async ({ page }) => {
  const errors = await openAs(page, 'reception');
  await expect(rail(page).getByRole('button', { name: /Захиалга\s*\d+/ })).toBeVisible();
  await expect.poll(() => page.title()).toMatch(/^\(\d+\) /);
  await rail(page).getByRole('button', { name: 'Захиалга' }).click();
  await expect(page.getByRole('tab', { name: 'Өдрийн хуваарь' })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Хүсэлтүүд/ })).toHaveCount(0);
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tab', { name: 'Тохиргоо' }).click();
  const sound = page.getByRole('switch', { name: '⚠️ тэмдэгтэй шинэ захиалгын дуут дохио' });
  await expect(sound).toBeChecked();
  await sound.click();
  await expect(sound).not.toBeChecked();
  expect(errors).toEqual([]);
});

test('өдрийн хаалт Бэлэн, Карт, Данс-аар тусдаа', async ({ page }) => {
  const errors = await openAs(page, 'reception');
  await rail(page).getByRole('button', { name: 'Төлбөр' }).click();
  await page.getByRole('tab', { name: 'Өдрийн хаалт' }).click();
  const card = page.getByTestId('day-closing');
  await expect(card.getByTestId('total-cash')).toContainText('₮');
  await expect(card.getByTestId('total-card')).toContainText('₮');
  await expect(card.getByTestId('total-transfer')).toContainText('₮');
  await card.getByRole('button', { name: 'Өмнөх өдөр' }).click();
  await expect(card.getByRole('button', { name: 'Дараах өдөр' })).toBeEnabled();
  expect(errors).toEqual([]);
});

test('файлыг чирж оруулах, QR-аар утаснаас зураг оруулах', async ({ page, browser }) => {
  const errors = await openAs(page, 'reception');
  await openPatient(page, WAITING);
  await page.getByRole('tab', { name: 'Зураг, баримт' }).click();
  const files = page.getByTestId('patient-files');

  const dropped = await page.evaluateHandle((b64) => {
    const data = new DataTransfer();
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    data.items.add(new File([bytes], 'drop-1.png', { type: 'image/png' }));
    data.items.add(new File([bytes], 'drop-2.png', { type: 'image/png' }));
    return data;
  }, PNG.toString('base64'));
  await files.getByTestId('drop-zone').dispatchEvent('drop', { dataTransfer: dropped });
  await toast(page, '2 файл нэмлээ. Өвчтөнд харагдахгүй.');
  await expect(files.getByTestId('file-row')).toHaveCount(2);

  const created = page.waitForResponse((r) => r.url().endsWith('/upload-links') && r.status() === 201);
  await files.getByRole('button', { name: 'Утаснаас (QR)' }).click();
  const { path } = (await (await created).json()) as { path: string };
  await expect(page.getByTestId('qr-upload').getByRole('img', { name: 'Зураг оруулах QR код' })).toBeVisible();

  // The same staff member's phone: signed in, opens the link from the QR code.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const phonePage = await phone.newPage();
  const phoneErrors = await openAs(phonePage, 'reception');
  await phonePage.goto(`${REAL}${path}`);
  const upload = phonePage.getByTestId('phone-upload');
  await expect(upload).toContainText(WAITING);
  await upload.getByLabel('Зураг сонгох').setInputFiles({ name: 'utas.png', mimeType: 'image/png', buffer: PNG });
  await expect(upload.getByRole('status')).toContainText('1 зураг өвчтөний картад нэмэгдлээ');
  expect(phoneErrors).toEqual([]);
  await phone.close();

  // Another staff member cannot use it.
  const other = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const otherPage = await other.newPage();
  const otherErrors = await openAs(otherPage, 'admin');
  await otherPage.goto(`${REAL}${path}`);
  await expect(otherPage.getByTestId('phone-upload').getByRole('alert')).toContainText('үүсгэсэн ажилтан');
  dropExpected(
    otherErrors,
    /^403 \/api\/upload-links\//,
    'Failed to load resource: the server responded with a status of 403 (Forbidden)',
  );
  expect(otherErrors).toEqual([]);
  await other.close();

  await page.getByTestId('qr-upload').getByRole('button', { name: 'Дууссан' }).click();
  await expect(files.getByTestId('file-row')).toHaveCount(3);
  expect(errors).toEqual([]);
});

const MODES = [
  { width: 1440, height: 900, scheme: 'light' },
  { width: 1440, height: 900, scheme: 'dark' },
  { width: 390, height: 844, scheme: 'light' },
  { width: 390, height: 844, scheme: 'dark' },
] as const;

/** New and changed reception screens; each one is checked for overflow and saved as a screenshot. */
const SCREENS: { name: string; open: (page: Page) => Promise<void>; close?: (page: Page) => Promise<void> }[] = [
  {
    name: 'today',
    open: async (page) => {
      await rail(page).getByRole('button', { name: 'Нүүр' }).click();
      await page.getByRole('tab', { name: '101' }).click();
      await expect(page.getByTestId('wait-label').first()).toBeVisible();
    },
  },
  {
    name: 'booking-repeat',
    open: async (page) => {
      await rail(page).getByRole('button', { name: 'Захиалга' }).click();
      await page.getByRole('button', { name: '+ Шинэ захиалга' }).click();
      await page.getByRole('dialog').getByRole('textbox', { name: 'Өвчтөн хайх' }).fill('Бат-Эрдэнэ');
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /Демо Бат-Эрдэнэ/ })
        .click();
      await expect(page.getByTestId('repeat-last')).toBeVisible();
    },
    close: closeDialog,
  },
  {
    name: 'duplicate',
    open: async (page) => {
      await rail(page).getByRole('button', { name: 'Өвчтөн' }).click();
      await page.getByRole('button', { name: '+ Өвчтөн нэмэх' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('textbox', { name: 'Овог нэр' }).fill('Демо Ганзориг');
      await dialog.getByRole('textbox', { name: 'Утас' }).fill('77112233');
      await dialog.getByRole('button', { name: 'Хадгалах' }).click();
      await expect(dialog.getByTestId('duplicate-warning')).toBeVisible();
    },
    close: closeDialog,
  },
  {
    name: 'closing',
    open: async (page) => {
      await rail(page).getByRole('button', { name: 'Төлбөр' }).click();
      await page.getByRole('tab', { name: 'Өдрийн хаалт' }).click();
      await expect(page.getByTestId('total-cash')).toBeVisible();
    },
  },
  {
    name: 'patient-files',
    open: async (page) => {
      await openPatient(page, WAITING);
      await page.getByRole('tab', { name: 'Зураг, баримт' }).click();
      await expect(page.getByTestId('drop-zone')).toBeVisible();
    },
  },
  {
    name: 'qr',
    open: async (page) => {
      await page.getByRole('button', { name: 'Утаснаас (QR)' }).click();
      await expect(page.getByRole('img', { name: 'Зураг оруулах QR код' })).toBeVisible();
    },
    close: async (page) => {
      await page.getByTestId('qr-upload').getByRole('button', { name: 'Дууссан' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    },
  },
  {
    name: 'settings',
    open: async (page) => {
      await rail(page).getByRole('button', { name: 'Профайл' }).click();
      await page.getByRole('tab', { name: 'Тохиргоо' }).click();
      await expect(page.getByRole('switch', { name: '⚠️ тэмдэгтэй шинэ захиалгын дуут дохио' })).toBeVisible();
    },
  },
];

async function closeDialog(page: Page): Promise<void> {
  await page.getByRole('dialog').getByRole('button', { name: 'Хаах', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

async function shot(page: Page, name: string, mode: (typeof MODES)[number]): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${name}: хэвтээ гүйлгэх`).toBeLessThanOrEqual(0);
  if (process.env.SCREENSHOTS) {
    await page.screenshot({
      path: `docs/screenshots/2b/${name}-${mode.width}-${mode.scheme}.jpg`,
      fullPage: true,
      quality: 70,
    });
  }
}

for (const mode of MODES) {
  test(`${mode.width}px, ${mode.scheme === 'dark' ? 'харанхуй' : 'цайвар'}: ресепшний шинэ дэлгэц алдаагүй`, async ({
    browser,
  }) => {
    // Many screens in one test: CI machines are slower than the 30 s default allows.
    test.slow();
    const context = await browser.newContext({
      viewport: { width: mode.width, height: mode.height },
      colorScheme: mode.scheme,
    });
    const page = await context.newPage();
    const errors = await openAs(page, 'reception');
    for (const screen of SCREENS) {
      await screen.open(page);
      await shot(page, screen.name, mode);
      if (screen.close) await screen.close(page);
    }

    // The phone page opened from a QR code.
    await openPatient(page, WAITING);
    await page.getByRole('tab', { name: 'Зураг, баримт' }).click();
    const created = page.waitForResponse((r) => r.url().endsWith('/upload-links') && r.status() === 201);
    await page.getByRole('button', { name: 'Утаснаас (QR)' }).click();
    const { path } = (await (await created).json()) as { path: string };
    await page.getByTestId('qr-upload').getByRole('button', { name: 'Дууссан' }).click();
    await page.goto(`${REAL}${path}`);
    await expect(page.getByTestId('phone-upload')).toContainText(WAITING);
    await shot(page, 'phone-upload', mode);

    expect(errors).toEqual([]);
    await context.close();
  });
}
