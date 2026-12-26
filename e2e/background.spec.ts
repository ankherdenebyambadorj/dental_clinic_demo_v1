import { expect, test, type Page } from '@playwright/test';

/**
 * Round 5: the old video background is gone. /staff and /doctor draw the dashboard design's pale
 * wash in CSS; no video, poster or background request. The API is faked; only fake data.
 */
const CLINIC = {
  name: 'Туршилтын Шүдний Эмнэлэг',
  phone: '70110022',
  address: '',
  logoUrl: null,
  siteUrl: null,
  facebookUrl: null,
  instagramUrl: null,
  hours: {},
  branches: [],
};

async function open(page: Page, path: '/staff' | '/doctor'): Promise<{ errors: string[]; media: string[] }> {
  const errors: string[] = [];
  const media: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.pathname.startsWith('/media/') || /\.(mp4|webm)$/.test(url.pathname)) media.push(url.pathname);
  });
  await page.route('**/api/public/clinic', (r) => r.fulfill({ json: CLINIC }));
  await page.route('**/api/public/auth-config', (r) => r.fulfill({ json: { mode: 'dev' } }));
  await page.goto(path);
  await expect(page.getByTestId('clinic-name')).toHaveText(CLINIC.name);
  return { errors, media };
}

for (const size of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  for (const path of ['/staff', '/doctor'] as const) {
    test(`${path} ${size.width}px: видео, зураг дэвсгэр байхгүй, зөвхөн CSS дэвсгэр`, async ({ page }) => {
      await page.setViewportSize(size);
      const { errors, media } = await open(page, path);
      await expect(page.locator('video')).toHaveCount(0);
      await expect(page.getByTestId('bg-video')).toHaveCount(0);
      await expect(page.getByTestId('bg-poster')).toHaveCount(0);
      await expect(page.getByTestId('glass-bg')).toHaveCSS('position', 'fixed');
      await expect(page.getByTestId('page-wash')).toBeAttached();
      expect(media).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test('хуучин видео файлууд серверээс устсан', async ({ page }) => {
  for (const path of ['/media/bg-loop.mp4', '/media/bg-loop-720.mp4', '/media/bg-poster.jpg']) {
    const res = await page.request.get(path);
    expect(res.headers()['content-type'] ?? '', path).not.toMatch(/video|image\/jpeg/);
  }
});
