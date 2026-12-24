import { expect, test, type Page } from '@playwright/test';
import { overflowing } from './support/layout';
import { exactText, networkSettled, openAs, rail } from './support/staff';

// R2.9: every home card for every role, at a laptop, a wide screen and a phone, without horizontal overflow.
const WIDTHS = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
  { width: 390, height: 844 },
] as const;
const ROLES = ['admin', 'reception', 'doctor'] as const;

/** Chips and pills that should stay on one line. */
async function wrapped(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const bad: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('[data-testid="room-status"] .pill')) {
      const line = parseFloat(getComputedStyle(el).lineHeight) || 20;
      if (el.getBoundingClientRect().height > line * 1.8) bad.push(`pill wraps: «${el.textContent}»`);
    }
    const leads = [...document.querySelectorAll<HTMLElement>('[data-testid="call-leads"] button')];
    if (new Set(leads.map((b) => Math.round(b.getBoundingClientRect().top))).size > 1) {
      bad.push('5/10/15/30 мин buttons are not in one row');
    }
    return bad;
  });
}

for (const size of WIDTHS) {
  test.describe(`${size.width}px`, () => {
    // The built-in page closes after each test: an open page keeps animating the background.
    test.use({ viewport: size });
    for (const role of ROLES) {
      test(`${size.width}px, ${role}: нүүрний бүх карт хэвтээ чиглэлд халихгүй`, async ({ page }) => {
        const errors = await openAs(page, role);
        await rail(page).getByRole('button', { name: 'Нүүр' }).click();
        const tabs = page.getByRole('tablist', { name: 'Нүүр хэсгүүд' }).getByRole('tab');
        await expect(tabs.first()).toBeVisible();
        await expect(page.locator('section.glass-card').first()).toBeVisible();
        // By name, not by position: live updates can add a tab (a new room) while the test runs.
        const labels = await tabs.allTextContents();
        for (const [i, label] of labels.entries()) {
          const tab = tabs.filter({ hasText: exactText(label) });
          await tab.click();
          await expect(tab).toHaveAttribute('aria-selected', 'true');
          // Lists load after the tab opens; wait until the network is quiet before measuring.
          await networkSettled(page);
          expect([...(await overflowing(page)), ...(await wrapped(page))], `${role} · ${label}`).toEqual([]);
          if (process.env.SCREENSHOTS && i === 0) {
            await page.screenshot({
              path: `docs/screenshots/r2/home-${role}-${size.width}.jpg`,
              quality: 70,
              fullPage: true,
            });
          }
        }
        expect(errors).toEqual([]);
      });
    }
  });
}
