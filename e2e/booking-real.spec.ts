import { expect, test } from '@playwright/test';
import { SETTINGS_PHONE } from './global-setup';

const REAL_SERVER = 'http://localhost:5175';
const SEED_DEMO_PHONE = '77000000';

/** Real server and database (fake seed). "Зүүн салбар" has no phone, so the clinic phone is used. */
test('дууссан дэлгэц тохиргооны жинхэнэ утсыг харуулна, демо дугаарыг биш', async ({ page }) => {
  await page.goto(`${REAL_SERVER}/book`);
  await expect(page).toHaveTitle('Инээмсэглэл Демо Шүдний Эмнэлэг');
  await page.getByRole('button', { name: /Зүүн салбар/ }).click();
  await page.getByRole('button', { name: /Шүдний ломбо/ }).click();
  await page.getByRole('button', { name: 'Демо Эмч Тэмүүлэн' }).click();
  // Days later than today, so a slot is free whatever the time of the run.
  await page
    .getByRole('button', { name: /^\d{4}\.\d{2}\.\d{2}/ })
    .nth(2)
    .click();
  await page
    .getByRole('button', { name: /^\d{2}:\d{2}$/ })
    .first()
    .click();
  await page.getByLabel('Нэр').fill('Туршилт Онлайн');
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  await page.getByLabel('Утас (8 орон)').fill('80009911');
  await page.getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  await page.getByRole('button', { name: 'Захиалга илгээх' }).click();
  await expect(page.getByTestId('done-phone')).toHaveText(`Ресепшн ${SETTINGS_PHONE} дугаарт залгаж баталгаажуулна.`);
  await expect(page.locator('body')).not.toContainText(SEED_DEMO_PHONE);
});
