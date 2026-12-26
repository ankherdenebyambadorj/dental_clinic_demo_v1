import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from './global-setup';
import { openWithEmail, rail, visitAllTabs } from './support/staff';

/**
 * Round 5: a badge (pill) never sticks out of the card it sits in, at any width. The leave badge
 * «Чөлөө: Хүлээгдэж буй» on a day of «Миний хуваарь, чөлөө» was the case the clinic saw.
 */
const REAL = 'http://localhost:5175';
const STAFF = { id: '70000000-0000-4000-8000-0000000000b1', email: 'e2e.badges@example.com' };
const WIDTHS = [390, 1366, 1920] as const;

/** Pills whose box is wider than, or outside, the card (list item, section or dialog) holding them. */
async function spilledPills(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const pill of Array.from(document.querySelectorAll<HTMLElement>('.pill, [class*="pill-"]'))) {
      const r = pill.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const card = pill.parentElement?.closest<HTMLElement>('li, section, article, [role="dialog"], .glass-item');
      if (!card) continue;
      const c = card.getBoundingClientRect();
      if (r.left < c.left - 0.5 || r.right > c.right + 0.5 || r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5) {
        out.push(`«${pill.textContent?.trim() ?? ''}» ${Math.round(r.right - c.right)}px`);
      }
    }
    return out;
  });
}

/** A weekday 3–12 days ahead (inside the 14 days the schedule shows). */
function workDay(): string {
  const d = new Date(Date.now() + 8 * 3600_000);
  d.setUTCDate(d.getUTCDate() + 3);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

test.beforeAll(async ({ request }) => {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query<{ id: string }>('select id from public.branches order by name limit 1');
    await client.query(
      `insert into public.staff (id, email, full_name, role, branch_id) values ($1, $2, 'Туршилт Тэмдэг', 'reception', $3)
       on conflict (id) do nothing`,
      [STAFF.id, STAFF.email, rows[0].id],
    );
    await client.query('delete from public.staff_requests where staff_id = $1', [STAFF.id]);
  } finally {
    await client.end();
  }
  const sent = await request.post(`${REAL}/api/staff-requests`, {
    headers: { Authorization: `Bearer dev:${STAFF.email}` },
    data: { kind: 'leave', workDate: workDay(), reason: 'Тэмдгийн шалгалт' },
  });
  expect(sent.status()).toBe(201);
});

for (const width of WIDTHS) {
  test(`${width}px: «Чөлөө: Хүлээгдэж буй» тэмдэг өдрийн картаас гарахгүй`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors = await openWithEmail(page, STAFF.email);
    await page.goto(`${REAL}/staff#/profile/schedule`);
    const badge = page.getByTestId('schedule-day').getByText('Чөлөө: Хүлээгдэж буй');
    await expect(badge).toBeVisible();
    expect(await spilledPills(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

for (const width of [390, 1366] as const) {
  for (const role of ['admin', 'reception'] as const) {
    test(`${width}px, ${role}: бүх хэсгийн тэмдэг картаасаа гарахгүй`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const email = role === 'admin' ? 'e2e.admin@example.com' : 'demo.reception@example.com';
      const errors = await openWithEmail(page, email);
      const sections = await rail(page).getByRole('button').allTextContents();
      const bad: string[] = [];
      for (const raw of sections) {
        const section = raw.replace(/\d+$/, '').trim();
        await visitAllTabs(page, section);
        bad.push(...(await spilledPills(page)).map((b) => `${section}: ${b}`));
      }
      expect(bad).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test('390px, эмч (/doctor): бүх табын тэмдэг картаасаа гарахгүй', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('dev-auth-email', 'demo.doctor1@example.com'));
  await page.goto(`${REAL}/doctor`);
  const bad: string[] = [];
  for (const tab of ['Өнөөдөр', 'Хуваарь', 'Өвчтөн', 'Профайл']) {
    await page.getByRole('button', { name: tab, exact: true }).first().click();
    await page.waitForTimeout(500);
    bad.push(...(await spilledPills(page)).map((b) => `${tab}: ${b}`));
  }
  expect(bad).toEqual([]);
});
