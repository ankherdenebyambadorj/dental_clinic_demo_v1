import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Round 5: scroll motion on the website, /book and /app (CSS scroll-driven animations). While the
 * visitor scrolls through a page in either theme at a laptop, a wide screen and a phone, nothing
 * overflows sideways; at the end every animated element is fully shown. Reduced motion turns it off.
 * The staff screens have no motion. Real server, fake data.
 */
const REAL = 'http://localhost:5175';
const WIDTHS = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
  { width: 390, height: 844 },
] as const;
const THEMES = ['light', 'dark'] as const;
const PAGES = ['/', '/about', '/services', '/dentists', '/pricing', '/results', '/contact', '/book', '/app'];
const SHOTS = 'docs/screenshots/r5';

async function open(browser: Browser, theme: string, size: { width: number; height: number }, reduce = false) {
  const context = await browser.newContext({ viewport: size, reducedMotion: reduce ? 'reduce' : 'no-preference' });
  await context.addInitScript((t) => {
    if (window === window.top) localStorage.setItem('site-theme', t);
  }, theme);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { page, errors, close: () => context.close() };
}

/** Names of the motion keyframes running on the page now. */
const motion = (page: Page) =>
  page.evaluate(() => [
    ...new Set(
      document
        .getAnimations()
        .map((a) => (a as CSSAnimation).animationName)
        .filter((n) => n?.startsWith('m-')),
    ),
  ]);

/** Scrolls down in steps; returns the widest sideways overflow seen. */
async function scrollThrough(page: Page): Promise<number> {
  let worst = 0;
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += 350) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
    worst = Math.max(worst, await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
  }
  return worst;
}

for (const size of WIDTHS) {
  for (const theme of THEMES) {
    test(`${size.width}px, ${theme}: гүйлгэх хөдөлгөөн хэвтээ халилтгүй, эцэст бүх хэсэг бүрэн харагдана`, async ({
      browser,
    }) => {
      const v = await open(browser, theme, size);
      for (const path of PAGES) {
        await v.page.goto(`${REAL}${path}`);
        await expect(v.page.locator('.st main')).toBeVisible();
        await v.page.waitForLoadState('networkidle');
        expect(await scrollThrough(v.page), `${path}: хэвтээ халилт`).toBeLessThanOrEqual(0);
        // Back to the top and down again: what entered once is fully shown once it is on screen.
        await v.page.evaluate(() =>
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
        );
        // Scroll timelines catch up on the next frames.
        await v.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const faded = await v.page.evaluate(() =>
          document
            .getAnimations()
            .filter(
              (a) => (a as CSSAnimation).animationName === 'm-up' || (a as CSSAnimation).animationName === 'm-scale',
            )
            .map((a) => (a.effect as KeyframeEffect).target as Element)
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.bottom <= window.innerHeight && r.top >= 0 && Number(getComputedStyle(el).opacity) < 0.99;
            })
            .map((el) => el.className),
        );
        expect(faded, `${path}: дэлгэцэн дээр бүдэг үлдсэн хэсэг`).toEqual([]);
      }
      expect(v.errors).toEqual([]);
      await v.close();
    });
  }
}

test('нүүр хуудас: 10 төрлийн хөдөлгөөн ажиллана, staff дээр хөдөлгөөнгүй', async ({ browser }) => {
  const v = await open(browser, 'light', { width: 1366, height: 768 });
  await v.page.goto(`${REAL}/`);
  await expect(v.page.getByTestId('booking-preview')).toBeVisible();
  // Scroll-driven: progress bar, parallax (rings and hero drawing), reveal, heading, stagger, scale.
  expect((await motion(v.page)).sort()).toEqual(['m-drift', 'm-float', 'm-grow', 'm-scale', 'm-up', 'm-wipe']);
  await expect(v.page.locator('.s-progress')).toHaveCSS('position', 'fixed');
  // Stagger: the second card of a row starts later than the first.
  const ranges = await v.page
    .locator('main .s-grid')
    .first()
    .evaluate((g) => [...g.children].slice(0, 2).map((c) => getComputedStyle(c).animationRangeStart));
  expect(ranges[0]).not.toEqual(ranges[1]);
  // Sticky text beside the booking preview; smooth in-page scrolling.
  await expect(v.page.locator('.s-sticky-col')).toHaveCSS('position', 'sticky');
  await expect(v.page.locator('html')).toHaveCSS('scroll-behavior', 'smooth');
  await v.page.evaluate(() => window.scrollTo({ top: 900, behavior: 'instant' }));
  if (process.env.SCREENSHOTS) await v.page.screenshot({ path: `${SHOTS}/motion-home-1366.jpg`, quality: 70 });

  // Count-up on /about; the final numbers are the real counts.
  await v.page.goto(`${REAL}/about`);
  const counts = v.page.getByTestId('about-stats').locator('[data-count]');
  await expect(counts.first()).toBeVisible();
  for (const el of await counts.all()) await expect(el).toHaveText((await el.getAttribute('data-count')) ?? '');

  await v.page.goto(`${REAL}/staff`);
  await expect(v.page.getByRole('heading', { name: 'Ажилтны самбар' })).toBeVisible();
  expect(await motion(v.page)).toEqual([]);
  expect(v.errors).toEqual([]);
  await v.close();
});

test('хөдөлгөөн багасгах тохиргоотой бол гүйлгэх хөдөлгөөн бүгд унтарна', async ({ browser }) => {
  for (const theme of THEMES) {
    const v = await open(browser, theme, { width: 390, height: 844 }, true);
    for (const path of ['/', '/about', '/book']) {
      await v.page.goto(`${REAL}${path}`);
      await expect(v.page.locator('.st main')).toBeVisible();
      expect(await motion(v.page), path).toEqual([]);
      await expect(v.page.locator('.s-progress')).toBeHidden();
      await expect(v.page.locator('html')).toHaveCSS('scroll-behavior', 'auto');
    }
    if (process.env.SCREENSHOTS)
      await v.page.screenshot({ path: `${SHOTS}/motion-off-book-390-${theme}.jpg`, quality: 70 });
    expect(v.errors).toEqual([]);
    await v.close();
  }
});
