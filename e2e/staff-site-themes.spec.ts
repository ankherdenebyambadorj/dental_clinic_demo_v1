import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { overflowing } from './support/layout';
import { openAs } from './support/staff';

/**
 * Round 3: the public website, /book and the patient app (/app) in both site themes (light 2-A,
 * dark from 2-C) at a laptop, a wide screen and a phone, on the real server with fake data.
 */
const REAL = 'http://localhost:5175';
const WIDTHS = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
  { width: 390, height: 844 },
] as const;
const THEMES = ['light', 'dark'] as const;
const SITE = ['/', '/about', '/services', '/dentists', '/pricing', '/results', '/contact', '/faq', '/blog'];
const PATIENT = { id: '60000000-0000-4000-8000-0000000000e3', phone: '99003301' };
const EMAIL = 'e2e.theme.patient@example.com';
const shots = Boolean(process.env.SCREENSHOTS);

/** The user id the development verifier gives this e-mail (server/auth/verifier.ts). */
function devUserId(email: string): string {
  const h = createHash('sha256').update(email).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

test.beforeAll(async () => {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query(
      `insert into public.patients (id, full_name, phone) values ($1, 'Туршилт Загвар', $2) on conflict (id) do nothing`,
      [PATIENT.id, PATIENT.phone],
    );
    await client.query(
      `insert into public.patient_accounts (auth_user_id, email, phone, full_name, status, patient_id)
       values ($1, $2, $3, 'Туршилт Загвар', 'linked', $4) on conflict (auth_user_id) do nothing`,
      [devUserId(EMAIL), EMAIL, PATIENT.phone, PATIENT.id],
    );
  } finally {
    await client.end();
  }
});

/** Before any page script: the saved theme, the signed-in patient, and errors collected. */
async function prepare(page: Page, theme: 'light' | 'dark'): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(
    ([t, email]) => {
      // The top page only: embedded frames (the contact map) have no storage of this origin.
      if (window !== window.top) return;
      localStorage.setItem('site-theme', t);
      localStorage.setItem('dev-auth-email', email);
      localStorage.setItem('app-install-guide-seen', '1');
    },
    [theme, EMAIL] as const,
  );
  return errors;
}

/** WCAG contrast ratio of two "rgb(r, g, b)" colours. */
async function contrast(page: Page, text: string, background: string): Promise<number> {
  return page.evaluate(
    ([a, b]) => {
      const lum = (c: string) => {
        const [r, g, bl] = (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map((v) => {
          const s = Number(v) / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
      };
      const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (l1 + 0.05) / (l2 + 0.05);
    },
    [text, background] as const,
  );
}

/** The first visible page heading (or a card's text) against the colour actually behind it. */
async function checkTheme(page: Page, theme: 'light' | 'dark') {
  if (theme === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  else await expect(page.locator('html')).not.toHaveAttribute('data-theme', /./);
  const [fg, bg] = await page.evaluate(() => {
    const el =
      [...document.querySelectorAll<HTMLElement>('h1')].find((h) => h.checkVisibility()) ??
      document.querySelector<HTMLElement>('.s-card h2, .s-card p');
    if (!el) return ['', ''];
    let box: HTMLElement | null = el;
    while (box) {
      const style = getComputedStyle(box);
      // A gradient banner: its first colour stop.
      const stop = /rgba?\([^)]*\)/.exec(style.backgroundImage);
      if (stop) return [getComputedStyle(el).color, stop[0]];
      if (!/rgba\(0, 0, 0, 0\)|transparent/.test(style.backgroundColor)) {
        return [getComputedStyle(el).color, style.backgroundColor];
      }
      box = box.parentElement;
    }
    return [getComputedStyle(el).color, getComputedStyle(document.documentElement).backgroundColor];
  });
  expect(fg, 'a heading or card text').not.toBe('');
  expect(await contrast(page, fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
}

for (const size of WIDTHS) {
  for (const theme of THEMES) {
    test.describe(`${size.width}px ${theme}`, () => {
      test.use({ viewport: size });
      const page2A = theme === 'dark' ? 'rgb(11, 18, 32)' : 'rgb(232, 242, 254)';
      const label = theme === 'dark' ? 'харанхуй' : 'цайвар';

      test(`${size.width}px, ${label}: вэбсайтын бүх хуудас ба /book хэвтээ чиглэлд халихгүй`, async ({ page }) => {
        const errors = await prepare(page, theme);
        const bad: string[] = [];
        for (const path of [...SITE, '/book']) {
          await page.goto(`${REAL}${path}`);
          await expect(page.getByRole('navigation', { name: 'Вэбсайтын цэс' })).toBeVisible();
          await page.waitForLoadState('networkidle');
          await expect(page.locator('.st').first()).toHaveCSS('background-color', page2A);
          await checkTheme(page, theme);
          bad.push(...(await overflowing(page, '.s-card')).map((b) => `${path}: ${b}`));
          if (shots && (path === '/' || path === '/book')) {
            await page.evaluate(() => {
              // Time-based entrance animations only; scroll-driven ones follow the scroll position.
              for (const a of document.getAnimations()) {
                if (a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().endTime !== Infinity)
                  a.finish();
              }
            });
            const name = path === '/' ? 'home' : 'book';
            await page.screenshot({ path: `docs/screenshots/r4/site-${name}-${theme}-${size.width}.jpg`, quality: 70 });
          }
        }
        expect(bad).toEqual([]);
        expect(errors).toEqual([]);
      });

      test(`${size.width}px, ${label}: өвчтөний апп (/app) бүх таб халихгүй`, async ({ page }) => {
        const errors = await prepare(page, theme);
        await page.goto(`${REAL}/app`);
        // The side menu on wide screens, the chip row on phones (Canva /app pages).
        const menu = page
          .getByRole('navigation', { name: 'Өвчтөний цэс' })
          .or(page.getByRole('group', { name: 'Өвчтөний цэс' }))
          .filter({ visible: true });
        await expect(menu).toBeVisible();
        await expect(page.locator('.st')).toHaveCSS('background-color', page2A);
        const bad: string[] = [];
        for (const tab of ['Миний цагууд', 'Эмчилгээ', 'Төлбөр', 'Миний профайл']) {
          await menu.getByRole('button', { name: tab }).click();
          await page.waitForLoadState('networkidle');
          // Text on its card, or on the page when the tab is empty (no card).
          const card = page.locator('.s-app-main .s-card').first();
          const host = (await card.count()) > 0 ? card : page.locator('.s-app-main p').first();
          await expect(host).toBeVisible();
          const fg = await host.evaluate((el) => getComputedStyle(el).color);
          const bg =
            (await card.count()) > 0 ? await card.evaluate((el) => getComputedStyle(el).backgroundColor) : page2A;
          expect(await contrast(page, fg, bg), `${tab}: text contrast`).toBeGreaterThanOrEqual(4.5);
          bad.push(...(await overflowing(page, '.s-card')).map((b) => `${tab}: ${b}`));
        }
        if (shots) await page.screenshot({ path: `docs/screenshots/r4/app-${theme}-${size.width}.jpg`, quality: 70 });
        expect(bad).toEqual([]);
        expect(errors).toEqual([]);
      });
    });
  }
}

test('нар/сар товч: анхдагч цайвар, сонголтыг санана, ачаалахад харанхуй анивчихгүй', async ({ page }) => {
  await page.addInitScript(() => {
    // Records the theme at the moment <body> is parsed, before any React render.
    new MutationObserver((_, observer) => {
      if (!document.body) return;
      (window as unknown as { firstTheme: string }).firstTheme = document.documentElement.dataset.theme ?? 'light';
      observer.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(`${REAL}/`);
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /./);
  const toggle = page.getByTestId('theme-switch');
  await expect(toggle.getByRole('button', { name: 'Цайвар горим' })).toHaveAttribute('aria-pressed', 'true');
  await toggle.getByRole('button', { name: 'Харанхуй горим' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => localStorage.getItem('site-theme'))).toBe('dark');

  for (const path of ['/pricing', '/book', '/app']) {
    await page.goto(`${REAL}${path}`);
    expect(await page.evaluate(() => (window as unknown as { firstTheme: string }).firstTheme), path).toBe('dark');
  }
  await page.goto(`${REAL}/`);
  await page.getByTestId('theme-switch').getByRole('button', { name: 'Цайвар горим' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /./);
  expect(await page.evaluate(() => localStorage.getItem('site-theme'))).toBe('light');
});

test('харанхуй сонгосон ч ажилтны самбар ба эмчийн апп цайвар хэвээр', async ({ page }) => {
  await page.addInitScript(() => window === window.top && localStorage.setItem('site-theme', 'dark'));
  const errors = await openAs(page, 'admin');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /./);
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(232, 242, 254)');
  await expect(page.getByTestId('theme-switch')).toHaveCount(0);
  await page.goto(`${REAL}/doctor`);
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /./);
  expect(errors).toEqual([]);
});

test('хөдөлгөөн багасгах тохиргоотой бол сайтын шилжилт, хөдөлгөөн унтарна', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await page.goto(`${REAL}/`);
    const button = page.locator('.s-btn').first();
    await expect(button).toHaveCSS('transition-duration', '0s');
    await expect(button).toHaveCSS('animation-name', 'none');
  } finally {
    await context.close();
  }
});
