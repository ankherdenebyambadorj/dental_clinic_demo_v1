import { expect, test } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { openAs, PNG, rail, toast, visitAllTabs } from './support/staff';

// One database for the whole file: admin, then reception, then doctor.
test.describe.configure({ mode: 'serial' });

const SLOT_REASON = /Өнгөрсөн|Багтахгүй|Эмч завгүй|Давхцана|Өрөөгүй/;

test('админ: бүх хэсэг, өнөөдрийг зөвхөн харах, төлбөр авах, эмнэлгийн мэдээлэл солих', async ({ page, browser }) => {
  const errors = await openAs(page, 'admin');
  await expect(rail(page).getByRole('button')).toHaveText([
    /Нүүр/,
    /Захиалга/,
    /Эмчилгээ/,
    /Өвчтөн/,
    /Төлбөр/,
    /Профайл/,
  ]);

  // Нүүр: period cards, no call reminders for the admin.
  await visitAllTabs(page, 'Нүүр');
  await expect(page.getByTestId('admin-cards')).toBeVisible();
  await page.getByRole('tab', { name: 'Өнөөдөр' }).click();
  await expect(page.getByTestId('call-reminders')).toHaveCount(0);

  // Өнөөдөр is read only for the admin: no action buttons. Reception seats, the doctor finishes,
  // and the admin sees who is with whom right now and who saw whom today.
  const item = page.getByTestId('today-item').filter({ hasText: 'Демо Бат-Эрдэнэ' });
  await expect(item).toBeVisible();
  await expect(item.getByRole('button')).toHaveCount(0);
  await expect(page.getByTestId('today-list')).toContainText('Зөвхөн харах');
  await expect(page.getByTestId('right-now')).toContainText('Одоо үзлэг явагдаагүй');
  const refresh = () => page.getByTestId('today-list').getByRole('button', { name: 'Шинэчлэх' }).click();

  const reception = await (await browser.newContext()).newPage();
  const receptionErrors = await openAs(reception, 'reception');
  await reception
    .getByTestId('today-item')
    .filter({ hasText: 'Демо Бат-Эрдэнэ' })
    .getByRole('button', { name: 'Өрөөнд оруулах' })
    .click();
  await toast(reception, 'Демо Бат-Эрдэнэ өрөөнд орлоо');
  expect(receptionErrors).toEqual([]);
  await reception.context().close();

  await refresh();
  const now = page.getByTestId('right-now-item').filter({ hasText: 'Демо Бат-Эрдэнэ' });
  await expect(now).toContainText('Демо Эмч Болд');
  await expect(now).toContainText('101 өрөө');
  // Room status (admin only): a running treatment, otherwise free.
  await expect(page.getByTestId('room-status-item').filter({ hasText: /^101/ })).toContainText('Эмчилгээ явж байна');
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: 'docs/screenshots/r2b/admin-today-1440.jpg', quality: 70 });

  // Round 2: reception finishes the treatment; «Дараа төлнө» leaves the whole bill for the steps below.
  const desk = await (await browser.newContext()).newPage();
  const deskErrors = await openAs(desk, 'reception');
  await desk
    .getByTestId('today-item')
    .filter({ hasText: 'Демо Бат-Эрдэнэ' })
    .getByRole('button', { name: 'Дуусгах' })
    .click();
  await desk.getByTestId('finish-dialog').getByRole('button', { name: 'Дараа төлнө' }).click();
  await toast(desk, 'Эмчилгээ дууслаа. 80,000₮ үлдэгдэлтэй.');
  expect(deskErrors).toEqual([]);
  await desk.context().close();

  await refresh();
  await expect(page.getByTestId('right-now-item')).toHaveCount(0);
  const seen = page.getByTestId('seen-item').filter({ hasText: 'Демо Бат-Эрдэнэ' });
  await expect(seen).toContainText('Демо Эмч Болд');
  await expect(seen).toContainText('101 өрөө');
  await expect(seen).not.toContainText('…');
  await expect(page.getByTestId('room-status-item').filter({ hasText: /^101/ })).toContainText('Сул');

  // Bill → partial payment → refund, from the payments section.
  await rail(page).getByRole('button', { name: 'Төлбөр' }).click();
  await page.getByTestId('invoice-row').filter({ hasText: 'Демо Бат-Эрдэнэ' }).first().click();
  await expect(page.getByTestId('invoice-detail')).toContainText('80,000₮');
  await page.getByRole('textbox', { name: 'Төлөх дүн' }).fill('30000');
  await page.getByRole('button', { name: 'Карт', exact: true }).click();
  await page.getByRole('button', { name: 'Төлбөр бүртгэх' }).click();
  await toast(page, '30,000₮ төлбөр бүртгэлээ');
  await page.getByRole('button', { name: 'Бүтэн' }).click();
  await page.getByRole('button', { name: 'Төлбөр бүртгэх' }).click();
  await toast(page, '50,000₮ төлбөр бүртгэлээ');
  await expect(page.getByTestId('payment-form')).toHaveCount(0);
  await page.getByRole('button', { name: 'Буцаалт хийх' }).click();
  await page.getByRole('textbox', { name: 'Буцаах дүн' }).fill('5000');
  await page.getByRole('textbox', { name: 'Буцаалтын шалтгаан' }).fill('Туршилтын буцаалт');
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  await page.getByRole('button', { name: 'Тийм, буцаах' }).click();
  await toast(page, 'Буцаалт бүртгэлээ');
  await expect(page.getByTestId('payment-history')).toContainText('Туршилтын буцаалт');

  for (const section of ['Захиалга', 'Эмчилгээ', 'Өвчтөн', 'Төлбөр', 'Профайл']) await visitAllTabs(page, section);

  // Эмнэлэг: SVG refused, PNG previewed, saved name shows at once in the clinic chip and title.
  await page.getByRole('tab', { name: 'Эмнэлэг' }).click();
  const card = page.getByTestId('clinic-info-card');
  await card
    .getByLabel('Лого сонгох')
    .setInputFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
  await expect(card.getByRole('alert')).toContainText('Зөвхөн PNG, JPG эсвэл WebP');
  await card.getByLabel('Лого сонгох').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
  await expect(card.getByTestId('logo-preview').locator('img')).toBeVisible();
  await card.getByRole('textbox', { name: 'Эмнэлгийн нэр' }).fill('Туршилтын Инээмсэглэл');
  await card.getByRole('button', { name: 'Хадгалах' }).click();
  await toast(page, 'Хадгаллаа');
  await expect(page.getByTestId('clinic-name')).toHaveText('Туршилтын Инээмсэглэл');
  await expect(page).toHaveTitle(/Туршилтын Инээмсэглэл/);
  await card.getByRole('button', { name: 'Лого устгах' }).click();
  await card.getByRole('button', { name: 'Хадгалах' }).click();
  await expect(card.getByTestId('logo-preview')).toHaveText('🦷');

  // A new room appears in the list.
  const rooms = page.getByTestId('rooms-card');
  await rooms.getByRole('button', { name: '+ Өрөө' }).click();
  await page.getByRole('textbox', { name: 'Өрөөний нэр' }).fill('103');
  await page.getByRole('dialog').getByRole('button', { name: 'Хадгалах' }).click();
  await expect(rooms).toContainText('103');

  // Settings tab shows the saved clinic info.
  await page.getByRole('tab', { name: 'Тохиргоо' }).click();
  await expect(page.getByTestId('clinic-readonly')).toContainText('Туршилтын Инээмсэглэл');
  await expect(page.getByTestId('limits-card')).toBeVisible();

  expect(errors).toEqual([]);
});

/** Demo Oyunchimeg's appointment, made by global-setup 8 minutes after the run started. */
const CALL_APPOINTMENT = '71000000-0000-4000-8000-000000000002';

test('ресепшн: залгах сануулга, баталгаажуулах, ирсэн, шинэ захиалга', async ({ page }) => {
  // The full suite runs longer than 8 minutes, so put the appointment 8 minutes from now again:
  // the reminder only lists appointments that are still ahead.
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    const moved = await client.query(
      `update public.appointments
          set starts_at = date_trunc('minute', now()) + interval '8 minutes',
              ends_at = date_trunc('minute', now()) + interval '23 minutes'
        where id = $1 and status = 'confirmed'`,
      [CALL_APPOINTMENT],
    );
    expect(moved.rowCount).toBe(1);
  } finally {
    await client.end();
  }
  const errors = await openAs(page, 'reception');
  await expect(rail(page).getByRole('button')).toHaveText([/Нүүр/, /Захиалга/, /Өвчтөн/, /Төлбөр/, /Профайл/]);

  // Other specs' appointments may also be due when the suite runs, so work on this patient's row.
  const call = page.getByTestId('call-reminders').getByTestId('call-item').filter({ hasText: 'Демо Оюунчимэг' });
  await expect(call).toHaveCount(1);
  await toast(page, /минутын дараа: Демо Оюунчимэг руу холбогдоорой/);
  await call.getByRole('button', { name: '5 мин дараа' }).click();
  await toast(page, '5 минутын дараа дахин сануулна');

  // Online bookings are confirmed at once; a patient with repeated no-shows is marked ⚠️.
  const flagged = page.getByTestId('today-item').filter({ hasText: 'Демо Ганзориг' });
  await expect(flagged.getByTestId('review-mark')).toHaveText('⚠️ Шалгах');
  await expect(flagged.getByRole('button', { name: 'Баталгаажуулах' })).toHaveCount(0);
  if (process.env.SCREENSHOTS) {
    await page.getByTestId('today-list').screenshot({ path: 'docs/screenshots/r2e/review-mark-1440.jpg', quality: 70 });
  }
  await page
    .getByTestId('today-item')
    .filter({ hasText: 'Демо Оюунчимэг' })
    .first()
    .getByRole('button', { name: 'Ирсэн' })
    .click();
  await toast(page, 'Демо Оюунчимэг ирлээ');
  await visitAllTabs(page, 'Нүүр');

  // Wizard: one question per screen; disabled times say why.
  await rail(page).getByRole('button', { name: 'Захиалга' }).click();
  await page.getByRole('button', { name: '+ Шинэ захиалга' }).click();
  const wizard = page.getByRole('dialog');
  await wizard.getByRole('textbox', { name: 'Өвчтөн хайх' }).fill('Ганзориг');
  await wizard.getByRole('button', { name: /Демо Ганзориг/ }).click();
  // The service list entry ("· 15 мин"), not the "repeat last visit" shortcut that may also appear.
  await wizard.getByRole('button', { name: /Үзлэг, зөвлөгөө · 15 мин/ }).click();
  await wizard.getByRole('button', { name: 'Демо Эмч Сарнай' }).click();
  let booked = false;
  for (let day = 1; day < 6 && !booked; day += 1) {
    await page.getByTestId('wizard-day').getByRole('button').nth(day).click();
    const grid = wizard.getByTestId('time-grid');
    await expect(grid.or(wizard.getByText(/салбар амарна/))).toBeVisible();
    if (!(await grid.isVisible()) || (await grid.locator('button:enabled').count()) === 0) {
      await wizard.getByRole('button', { name: 'Буцах' }).click();
      continue;
    }
    for (const disabled of await grid.locator('button:disabled').all())
      await expect(disabled).toContainText(SLOT_REASON);
    await grid.locator('button:enabled').first().click();
    await wizard.getByRole('button', { name: 'Захиалах' }).click();
    booked = true;
  }
  await toast(page, /Захиалга үүслээ: Демо Ганзориг/);

  for (const section of ['Захиалга', 'Өвчтөн', 'Төлбөр', 'Профайл']) await visitAllTabs(page, section);
  await expect(page.getByRole('tab', { name: 'Эмнэлэг' })).toHaveCount(0);

  // Patient record: files are visible, the share switch is for doctors and admins only.
  await rail(page).getByRole('button', { name: 'Өвчтөн' }).click();
  await page.getByTestId('patient-row').filter({ hasText: 'Демо Бат-Эрдэнэ' }).click();
  await expect(page.getByTestId('patient-record')).toBeVisible();
  await page.getByRole('tab', { name: 'Зураг, баримт' }).click();
  await page.getByLabel('Файл сонгох').setInputFiles({ name: 'xray.png', mimeType: 'image/png', buffer: PNG });
  await toast(page, 'Файл нэмлээ. Өвчтөнд харагдахгүй.');
  await expect(page.getByTestId('file-row').first()).toContainText('Нууц');
  await expect(page.getByRole('switch', { name: 'Өвчтөнд харуулах' })).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('эмч: дараагийн өвчтөн, файлыг өвчтөнд харуулах, өөрийн профайл', async ({ page }) => {
  const errors = await openAs(page, 'doctor');
  await expect(rail(page).getByRole('button')).toHaveText([/Нүүр/, /Захиалга/, /Эмчилгээ/, /Өвчтөн/, /Профайл/]);
  await expect(page.getByTestId('next-patient')).toContainText('Демо Оюунчимэг');
  for (const section of ['Нүүр', 'Захиалга', 'Эмчилгээ', 'Өвчтөн', 'Профайл']) await visitAllTabs(page, section);

  await rail(page).getByRole('button', { name: 'Өвчтөн' }).click();
  await page.getByRole('tab', { name: 'Бүгд' }).click();
  await page.getByTestId('patient-row').filter({ hasText: 'Демо Бат-Эрдэнэ' }).click();
  await page.getByRole('tab', { name: 'Зураг, баримт' }).click();
  const share = page.getByRole('switch', { name: 'Өвчтөнд харуулах' }).first();
  await expect(share).toHaveAttribute('aria-checked', 'false');
  await share.click();
  await toast(page, 'Өвчтөнд харуулна');
  await expect(share).toHaveAttribute('aria-checked', 'true');

  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tab', { name: 'Профайл' }).click();
  await page.getByRole('textbox', { name: 'Утас' }).fill('99112233');
  await page.getByTestId('my-profile').getByRole('button', { name: 'Хадгалах' }).click();
  await toast(page, 'Хадгаллаа');

  expect(errors).toEqual([]);
});
