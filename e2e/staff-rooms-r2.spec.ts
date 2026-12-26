import { expect, test } from '@playwright/test';
import { openAs, rail, toast } from './support/staff';

test('админ 102 өрөөнд эмч онооно (тохиргоо хэвээр); Нүүрэнд өрөөний төлөвийн карт гарахгүй', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tablist', { name: 'Профайл хэсгүүд' }).getByRole('tab', { name: 'Эмнэлэг' }).click();
  const doctorOf102 = page.getByTestId('rooms-card').getByRole('combobox', { name: '102 өрөөний эмч' });
  await doctorOf102.selectOption({ label: 'Демо Эмч Сарнай' });
  await toast(page, 'Өрөөнд эмч оноолоо');

  // Round 5: the «Өрөөний төлөв» card is gone from the admin's home.
  await rail(page).getByRole('button', { name: 'Нүүр' }).click();
  await expect(page.getByTestId('right-now')).toBeVisible();
  await expect(page.getByTestId('room-status')).toHaveCount(0);
  await expect(page.getByText('Өрөөний төлөв')).toHaveCount(0);
  if (process.env.SCREENSHOTS) {
    await expect(page.getByRole('status')).toHaveCount(0, { timeout: 10_000 });
    await page.screenshot({ path: 'docs/screenshots/r5/admin-home-no-room-status-1366.jpg', quality: 70 });
  }

  // Put it back, so other tests see the plain room name.
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tablist', { name: 'Профайл хэсгүүд' }).getByRole('tab', { name: 'Эмнэлэг' }).click();
  await doctorOf102.selectOption({ value: '' });
  await toast(page, 'Өрөөний эмчийг арилгалаа');
  expect(errors).toEqual([]);
});

test('ресепшн, эмчид өрөөний төлөвийн карт харагдахгүй', async ({ browser }) => {
  for (const role of ['reception', 'doctor'] as const) {
    const page = await (await browser.newContext()).newPage();
    await openAs(page, role);
    await expect(page.getByTestId('today-list')).toBeVisible();
    await expect(page.getByTestId('room-status')).toHaveCount(0);
    await expect(page.getByText('Өрөөний төлөв')).toHaveCount(0);
    await page.context().close();
  }
});
