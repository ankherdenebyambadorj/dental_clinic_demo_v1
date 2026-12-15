import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { SITE_PAGES } from '../src/features/site/pages';

/**
 * "No 404, no error" crawler against the production build (project "production").
 * Opens every route directly, reloads it, follows every internal link it finds and
 * clicks every button of the website and /book, at 1440px and 390px, light and dark.
 */

const START = [...SITE_PAGES.map((p) => p.path), '/book', '/app', '/doctor', '/staff'];
/** Buttons are clicked only where clicking stays on this origin (sign-in buttons go to Google). */
const CLICK_BUTTONS_ON = (path: string) => !['/app', '/doctor', '/staff'].some((a) => path.startsWith(a));
const NOT_FOUND = 'Хуудас олдсонгүй';

interface Problems {
  list: string[];
}

/** Records console errors, page errors and any same-origin response of 400 or above. */
function watch(context: BrowserContext, origin: string): Problems {
  const problems: Problems = { list: [] };
  context.on('console', (m) => {
    if (m.type() === 'error') problems.list.push(`console: ${m.text()} @ ${m.page()?.url()}`);
  });
  context.on('weberror', (e) => problems.list.push(`page error: ${e.error().message}`));
  context.on('response', (r) => {
    if (r.url().startsWith(origin) && r.status() >= 400) problems.list.push(`${r.status()} ${r.url()}`);
  });
  context.on('requestfailed', (r) => {
    // A page that moves on cancels its pending requests (net::ERR_ABORTED): not an error.
    const failure = r.failure()?.errorText ?? '';
    if (r.url().startsWith(origin) && !failure.includes('ERR_ABORTED')) {
      problems.list.push(`failed ${r.url()} ${failure}`);
    }
  });
  return problems;
}

/** Scrolls to the bottom so lazy images load, then waits for the network to settle. */
async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 30));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForLoadState('networkidle');
}

/** Same-origin page links on the current page (tel:, maps and other sites are not followed). */
async function internalLinks(page: Page, origin: string): Promise<string[]> {
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  return hrefs
    .filter((h) => h.startsWith(origin))
    .map((h) => new URL(h).pathname)
    .filter((p) => !p.startsWith('/api/'));
}

async function expectPageOk(page: Page, path: string): Promise<void> {
  await expect(page.locator('#root')).not.toBeEmpty();
  await expect(page.getByText(NOT_FOUND), `${path} нь "олдсонгүй" хуудас`).toHaveCount(0);
}

/** Clicks each visible button once, reloading between clicks so every click starts fresh. */
async function clickEveryButton(page: Page, path: string): Promise<number> {
  const count = await page.locator('button:visible').count();
  for (let i = 0; i < count; i++) {
    const button = page.locator('button:visible').nth(i);
    if ((await button.count()) === 0 || !(await button.isEnabled())) continue;
    await button.click();
    await page.waitForLoadState('networkidle');
    await expectPageOk(page, `${path} (товч ${i + 1})`);
    await page.goto(path);
    await page.waitForLoadState('networkidle');
  }
  return count;
}

const MODES = [
  { width: 1440, height: 900, scheme: 'light' },
  { width: 1440, height: 900, scheme: 'dark' },
  { width: 390, height: 844, scheme: 'light' },
  { width: 390, height: 844, scheme: 'dark' },
] as const;

for (const mode of MODES) {
  test(`${mode.width}px, ${mode.scheme === 'dark' ? 'харанхуй' : 'цайвар'}: бүх хаяг, холбоос, товч 404, алдаагүй`, async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(240_000);
    const origin = baseURL ?? '';
    const context = await browser.newContext({
      baseURL: origin,
      viewport: { width: mode.width, height: mode.height },
      colorScheme: mode.scheme,
    });
    const problems = watch(context, origin);
    const page = await context.newPage();

    const queue = [...START];
    const visited = new Set<string>();
    let buttons = 0;
    while (queue.length > 0) {
      const path = queue.shift() as string;
      if (visited.has(path)) continue;
      visited.add(path);

      const response = await page.goto(path);
      expect(response?.status(), path).toBeLessThan(400);
      await settle(page);
      await expectPageOk(page, path);
      // A deep link must survive a reload.
      await page.reload();
      await settle(page);
      await expectPageOk(page, `${path} (reload)`);

      for (const link of await internalLinks(page, origin)) if (!visited.has(link)) queue.push(link);
      if (CLICK_BUTTONS_ON(path)) buttons += await clickEveryButton(page, path);
    }

    expect([...visited]).toEqual(expect.arrayContaining(START));
    expect(buttons).toBeGreaterThan(0);
    expect(problems.list).toEqual([]);
    await context.close();
  });
}

test('PWA: /app, /doctor service worker вэбсайт, /book, /staff-ийг эзэлдэггүй, manifest нь өөрийн хаягаа нээнэ', async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? '';
  const context = await browser.newContext({ baseURL: origin });
  const problems = watch(context, origin);
  const page = await context.newPage();

  for (const area of ['/app', '/doctor']) {
    const manifest = await (await page.request.get(`${area}/manifest.webmanifest`)).json();
    expect(manifest).toMatchObject({ start_url: area, scope: area, id: area });
    expect((await page.request.get(`${area}/sw.js`)).status()).toBe(200);
    for (const icon of manifest.icons as { src: string }[]) {
      expect((await page.request.get(icon.src)).status(), icon.src).toBe(200);
    }

    await page.goto(area);
    // The service worker is installed and controls its own area.
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? null)).toContain(`${area}/sw.js`);
  }

  // "/doctor" is a prefix of nothing on the website, and no worker ever covers "/".
  for (const path of [...SITE_PAGES.map((p) => p.path), '/book', '/staff']) {
    await page.goto(path);
    expect(await page.evaluate(() => navigator.serviceWorker.controller), path).toBeNull();
  }
  const scopes = await page.evaluate(async () =>
    (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname),
  );
  expect(scopes.sort()).toEqual(['/app', '/doctor']);
  expect(problems.list).toEqual([]);
  await context.close();
});

test('/tv/<хүчингүй түлхүүр>: хуудас нээгдэж, "хүчингүй" гэж ойлгомжтой хэлнэ; өөр алдаагүй', async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? '';
  const context = await browser.newContext({ baseURL: origin, viewport: { width: 1920, height: 1080 } });
  const problems = watch(context, origin);
  const page = await context.newPage();
  await page.goto('/tv/not-a-real-screen-token');
  await expect(page.getByRole('alert')).toContainText('хүчингүй');
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('хүчингүй');
  // The only refusals are the expected 404 of the queue and its console line.
  const unexpected = problems.list.filter((p) => !p.startsWith('404 ') && !p.includes('status of 404'));
  expect(unexpected).toEqual([]);
  expect(problems.list.filter((p) => p.startsWith('404 ')).every((p) => p.includes('/api/public/tv/'))).toBe(true);
  await context.close();
});

test('sitemap.xml, robots.txt: хаяг бүр нээгдэж, алдаагүй; нийтлэл бүр өөрийн гарчигтай', async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? '';
  const context = await browser.newContext({ baseURL: origin, viewport: { width: 1440, height: 900 } });
  const problems = watch(context, origin);
  const page = await context.newPage();
  const sitemap = await page.request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  expect(sitemap.headers()['content-type']).toContain('application/xml');
  const locs = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  // Each clinic runs on its own domain: the addresses use the request's own origin.
  expect(locs.every((l) => l.startsWith(origin))).toBe(true);
  for (const path of SITE_PAGES.map((p) => p.path)) expect(locs).toContain(origin + path);
  const articles = locs.filter((l) => new URL(l).pathname.startsWith('/blog/'));
  expect(articles.length).toBeGreaterThan(0);
  for (const loc of locs) {
    await page.goto(loc);
    await settle(page);
    await expect(page.getByText(NOT_FOUND)).toHaveCount(0);
  }
  // A blog article gets its own title and description from the server (search engines read these).
  const html = await (await page.request.get(new URL(articles[0]).pathname)).text();
  expect(html).toMatch(/<title>[^<]+ · [^<]+<\/title>/);
  expect(html).toContain(`<link rel="canonical" href="${articles[0]}"`);
  const robots = await (await page.request.get('/robots.txt')).text();
  expect(robots).toContain(`Sitemap: ${origin}/sitemap.xml`);
  expect(problems.list).toEqual([]);
  await context.close();
});
