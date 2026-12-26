import { expect, test, type Page } from '@playwright/test';
import { overflowing } from './support/layout';
import { exactText, networkSettled, openAs, openWithEmail, rail } from './support/staff';

// Round 3: the 2-A dashboard design on every staff page and in the doctor app, light only, at a laptop,
// a wide screen and a phone, without horizontal overflow.
const WIDTHS = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
  { width: 390, height: 844 },
] as const;
const ROLES = ['admin', 'reception', 'doctor'] as const;
const shots = Boolean(process.env.SCREENSHOTS);
const SLUG: Record<string, string> = {
  Нүүр: 'home',
  Захиалга: 'booking',
  Эмчилгээ: 'treatment',
  Өвчтөн: 'patients',
  Төлбөр: 'payments',
  Профайл: 'profile',
};

async function shot(page: Page, name: string, fullPage = true) {
  if (!shots) return;
  await page.screenshot({ path: `docs/screenshots/r4/${name}.jpg`, quality: 70, fullPage });
}

/** Opens every tab of the section that is open now and checks each one. */
async function checkTabs(page: Page, section: string): Promise<string[]> {
  const bad: string[] = [];
  const tabs = page.getByRole('tablist', { name: `${section} хэсгүүд` }).getByRole('tab');
  await expect(tabs.first()).toBeVisible();
  // By name, not by position: live updates can add a tab (a new room) while the test runs.
  const labels = await tabs.allTextContents();
  for (const label of labels) {
    const tab = tabs.filter({ hasText: exactText(label) });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await networkSettled(page);
    bad.push(...(await overflowing(page)).map((b) => `${section} › ${label}: ${b}`));
  }
  return bad;
}

for (const size of WIDTHS) {
  test.describe(`${size.width}px`, () => {
    // The built-in page closes after each test: an open page keeps animating the background.
    test.use({ viewport: size, colorScheme: 'dark' });
    test(`${size.width}px: ажилтны нэвтрэх хуудас (Canva 1) халихгүй, Google товчтой`, async ({ page }) => {
      await page.goto('http://localhost:5175/staff');
      await expect(page.getByRole('heading', { name: 'Ажилтны самбар' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Нэвтрэх' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Google-ээр нэвтрэх' })).toBeVisible();
      expect(await overflowing(page)).toEqual([]);
      await shot(page, `staff-sign-in-${size.width}`, false);
    });

    for (const role of ROLES) {
      test(`${size.width}px, ${role}: 2-A загвар, бүх хуудас хэвтээ чиглэлд халихгүй, харанхуй систем дээр ч цайвар`, async ({
        page,
      }) => {
        const errors = await openAs(page, role);
        // Light only: a dark system setting changes nothing.
        await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(232, 242, 254)');
        await expect(page.getByTestId('clinic-name')).not.toHaveText('');
        await expect(page.getByTestId('clinic-name')).not.toContainText('[');
        if (size.width >= 1024) await expect(page.getByTestId('today-label')).toHaveText(/^\d{4}\.\d{2}\.\d{2}, /);
        const sections = await rail(page).getByRole('button').allTextContents();
        expect(sections.length).toBeGreaterThan(2);
        const bad: string[] = [];
        for (const raw of sections) {
          const section = raw.replace(/\d+$/, '').trim();
          await rail(page).getByRole('button', { name: section }).click();
          await expect(page.getByRole('heading', { level: 1, name: section })).toBeVisible();
          bad.push(...(await checkTabs(page, section)));
          if (section === 'Нүүр' || (role === 'admin' && size.width === 1366)) {
            await page
              .getByRole('tablist', { name: `${section} хэсгүүд` })
              .getByRole('tab')
              .first()
              .click();
            await networkSettled(page);
            await shot(page, `staff-${role}-${SLUG[section] ?? 'section'}-${size.width}`);
          }
        }
        expect(bad).toEqual([]);
        expect(errors).toEqual([]);
      });
    }

    test(`${size.width}px: эмчийн апп (/doctor) 2-A загвар, бүх таб халихгүй`, async ({ page }) => {
      const errors = await openWithEmail(page, 'demo.doctor1@example.com');
      await page.goto('http://localhost:5175/doctor');
      const menu = page.getByRole('navigation', { name: 'Цэс' });
      await expect(menu).toBeVisible();
      await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(232, 242, 254)');
      const bad: string[] = [];
      for (const label of await menu.getByRole('button').allTextContents()) {
        await menu.getByRole('button', { name: label }).click();
        await networkSettled(page);
        bad.push(...(await overflowing(page)).map((b) => `${label}: ${b}`));
        if (label === 'Өнөөдөр') await shot(page, `doctor-app-${size.width}`, false);
      }
      expect(bad).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}
