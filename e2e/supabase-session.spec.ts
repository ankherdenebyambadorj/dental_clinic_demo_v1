import { expect, test, type Page } from '@playwright/test';

/**
 * The real supabase-js runs in the browser here. Only the network is faked:
 * the Supabase host (fake, never reached) and our API.
 */
const SUPABASE_URL = 'https://fakeref.supabase.co';
const STORAGE_KEY = 'sb-fakeref-auth-token';

const CLINIC = {
  name: 'Туршилтын Шүдний Эмнэлэг',
  phone: '77001122',
  address: '',
  logoUrl: null,
  siteUrl: null,
  facebookUrl: null,
  instagramUrl: null,
  hours: {},
  branches: [],
};

const STAFF_ME = {
  kind: 'staff',
  staff: {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'owner@example.com',
    fullName: 'Туршилтын Админ',
    role: 'admin',
    branchId: null,
    photoPath: null,
    phone: null,
  },
};

/** A stored Google session as supabase-js keeps it after the redirect back. Fake values only. */
async function storeSession(page: Page) {
  await page.addInitScript(
    ([key]) => {
      const now = Math.floor(Date.now() / 1000);
      const session = {
        access_token: 'fake-access-token',
        refresh_token: 'fake-refresh-token',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: now + 3600,
        user: {
          id: '00000000-0000-4000-8000-0000000000aa',
          aud: 'authenticated',
          email: 'owner@example.com',
          app_metadata: { provider: 'google' },
          user_metadata: {},
          created_at: new Date().toISOString(),
        },
      };
      localStorage.setItem(key, JSON.stringify(session));
    },
    [STORAGE_KEY],
  );
}

/** Fakes the API and the Supabase host; counts /api/me calls. */
async function setup(page: Page, answerMe: (n: number) => { status: number; json: object } | 'abort') {
  const calls = { me: 0 };
  await page.route('**/api/public/clinic', (r) => r.fulfill({ json: CLINIC }));
  await page.route('**/api/public/auth-config', (r) =>
    r.fulfill({ json: { mode: 'supabase', supabaseUrl: SUPABASE_URL, publishableKey: 'sb_publishable_fake' } }),
  );
  await page.route(`${SUPABASE_URL}/**`, (r) => r.fulfill({ status: 200, json: {} }));
  await page.route('**/api/me', (r) => {
    calls.me += 1;
    const answer = answerMe(calls.me);
    return answer === 'abort' ? r.abort('connectionreset') : r.fulfill(answer);
  });
  await storeSession(page);
  return calls;
}

test('Supabase сешнтэй ажилтан нэвтэрсний дараа хоосон карт биш үндсэн дэлгэц харна', async ({ page }) => {
  const calls = await setup(page, () => ({ status: 200, json: STAFF_ME }));
  await page.goto('/staff');
  await expect(page.getByText('Туршилтын Админ').first()).toBeVisible({ timeout: 10_000 });
  // supabase-js fires INITIAL_SESSION on every subscribe: that must not restart the session again and again.
  await page.waitForTimeout(1500);
  expect(calls.me).toBeLessThanOrEqual(2);
});

test('Supabase сешнтэй үйлчлүүлэгчийн апп /api/me-г давтан дуудаж сүлжээг дүүргэхгүй', async ({ page }) => {
  const calls = await setup(page, () => ({ status: 200, json: { kind: 'none', email: 'p@example.com' } }));
  await page.goto('/app');
  await expect(page.getByPlaceholder('Утасны дугаар (8 орон)')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1500);
  expect(calls.me).toBeLessThanOrEqual(2);
  // Sign-out comes back through onAuthStateChange (SIGNED_OUT).
  await page.getByRole('button', { name: 'Гарах' }).click();
  await expect(page.getByRole('button', { name: 'Google-ээр нэвтрэх' })).toBeVisible();
});

test('/api/me хариу өгөхгүй бол хоосон карт биш алдааны карт ба "Дахин оролдох" товч харна', async ({ page }) => {
  let hang = true;
  await setup(page, () => ({ status: 200, json: STAFF_ME }));
  await page.route('**/api/me', async (r) => {
    if (hang) return; // never answered
    await r.fulfill({ json: STAFF_ME });
  });
  await page.clock.install();
  await page.goto('/staff');
  await page.clock.fastForward(20_000);
  await expect(page.getByRole('alert')).toContainText('удаан');
  hang = false;
  await page.getByRole('button', { name: 'Дахин оролдох' }).click();
  await expect(page.getByText('Туршилтын Админ').first()).toBeVisible();
});
