import { expect, test } from '@playwright/test';
import { EMAILS, openAs, rail } from './support/staff';

/** Round 5: no «Хөдөлгөөнтэй дэвсгэр» switch and no video anywhere once signed in. */
test('ажилтны Тохиргоо болон эмчийн Профайлд "Хөдөлгөөнтэй дэвсгэр" сонголт байхгүй, видео байхгүй', async ({
  browser,
}) => {
  const admin = await (await browser.newContext()).newPage();
  const errors = await openAs(admin, 'admin');
  await rail(admin).getByRole('button', { name: 'Профайл' }).click();
  await admin.getByRole('tablist', { name: 'Профайл хэсгүүд' }).getByRole('tab', { name: 'Тохиргоо' }).click();
  await expect(admin.getByText('3D хөдөлгөөн')).toBeVisible();
  await expect(admin.getByText('Хөдөлгөөнтэй дэвсгэр')).toHaveCount(0);
  await expect(admin.locator('video')).toHaveCount(0);
  expect(errors).toEqual([]);

  const doctor = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await doctor.addInitScript((e) => localStorage.setItem('dev-auth-email', e), EMAILS.doctor);
  await doctor.goto('http://localhost:5175/doctor');
  await doctor.getByRole('navigation', { name: 'Цэс' }).getByRole('button', { name: 'Профайл' }).click();
  await expect(doctor.getByText('Интернэтгүй үед харахаар хадгалах')).toBeVisible();
  await expect(doctor.getByText('Хөдөлгөөнтэй дэвсгэр')).toHaveCount(0);
  await expect(doctor.locator('video')).toHaveCount(0);
});
