import { expect, test } from '@playwright/test';
import { openAs, rail, toast } from './support/staff';

test('админ 102 өрөөнд эмч онооно; Нүүрийн өрөөний төлөвт "Сарнай эмчийн өрөө" гэж харагдана', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tablist', { name: 'Профайл хэсгүүд' }).getByRole('tab', { name: 'Эмнэлэг' }).click();
  const doctorOf102 = page.getByTestId('rooms-card').getByRole('combobox', { name: '102 өрөөний эмч' });
  await doctorOf102.selectOption({ label: 'Демо Эмч Сарнай' });
  await toast(page, 'Өрөөнд эмч оноолоо');

  await rail(page).getByRole('button', { name: 'Нүүр' }).click();
  const status = page.getByTestId('room-status');
  await expect(status).toContainText('Сарнай эмчийн өрөө');
  await expect(status.getByTestId('room-status-item').filter({ hasText: 'Сарнай эмчийн өрөө' })).toContainText(
    /Сул|Эмчилгээ явж байна/,
  );
  // No cleaning step any more: no "ready" buttons in the card.
  await expect(status.getByRole('button')).toHaveCount(0);
  if (process.env.SCREENSHOTS)
    await status.screenshot({ path: 'docs/screenshots/r2d/room-status-1440.jpg', quality: 80 });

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
    await page.context().close();
  }
});
