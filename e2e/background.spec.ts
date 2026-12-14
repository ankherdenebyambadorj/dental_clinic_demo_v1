import { expect, test, type Page } from '@playwright/test';

/** The glass look: one video background behind every app. The API is faked; only fake data. */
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

/** The staff sign-in screen: /book and the website use the website design without the video. */
async function openSignIn(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api/public/clinic', (r) => r.fulfill({ json: CLINIC }));
  await page.route('**/api/public/auth-config', (r) => r.fulfill({ json: { mode: 'dev' } }));
  await page.goto('/staff');
  await expect(page.getByTestId('clinic-name')).toHaveText(CLINIC.name);
  return errors;
}

test('өргөн дэлгэц дээр дуугүй, давтагддаг бүтэн видео дэвсгэр тоглоно', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = await openSignIn(page);
  const video = page.getByTestId('bg-video');
  await expect(video).toHaveAttribute('src', '/media/bg-loop.mp4');
  await expect(video).toHaveAttribute('poster', '/media/bg-poster.jpg');
  await expect(video).toHaveAttribute('preload', 'metadata');
  await expect(video).toHaveAttribute('loop', '');
  await expect(video).toHaveAttribute('playsinline', '');
  await expect(video).toHaveCSS('object-fit', 'cover');
  await expect(page.getByTestId('glass-bg')).toHaveCSS('position', 'fixed');
  expect(await video.evaluate((v: HTMLVideoElement) => v.muted)).toBe(true);
  expect(errors).toEqual([]);
});

test('768px-ээс нарийн дэлгэц дээр жижиг (720p) видео авна', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSignIn(page);
  await expect(page.getByTestId('bg-video')).toHaveAttribute('src', '/media/bg-loop-720.mp4');
});

test('хөдөлгөөн багасгах тохиргоотой үед видео биш, зөвхөн зураг', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSignIn(page);
  await expect(page.getByTestId('bg-video')).toHaveCount(0);
  await expect(page.getByTestId('bg-poster')).toHaveAttribute('src', '/media/bg-poster.jpg');
});

test('"Хөдөлгөөнтэй дэвсгэр" унтраастай бол зөвхөн зураг', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('staff-prefs', JSON.stringify({ movingBackground: false })));
  await openSignIn(page);
  await expect(page.getByTestId('bg-video')).toHaveCount(0);
  await expect(page.getByTestId('bg-poster')).toBeVisible();
});

test('таб нуугдахад видео зогсоно', async ({ page }) => {
  await page.addInitScript(() => {
    let hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    (window as unknown as { setHidden: (h: boolean) => void }).setHidden = (h) => {
      hidden = h;
      document.dispatchEvent(new Event('visibilitychange'));
    };
  });
  await openSignIn(page);
  const video = page.getByTestId('bg-video');
  await expect(video).toBeAttached();
  await page.evaluate(() => (window as unknown as { setHidden: (h: boolean) => void }).setHidden(true));
  expect(await video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
});

test('видео, зураг одоогийн домэйноос уншигдана', async ({ page }) => {
  for (const path of ['/media/bg-poster.jpg', '/media/bg-loop-720.mp4']) {
    const res = await page.request.get(path);
    expect(res.status(), path).toBe(200);
  }
});
