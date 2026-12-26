import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';
import { fakeDicom } from '../src/features/mobile/fakeDicom';
import { E2E_DATABASE_URL } from './global-setup';
import { openAs, rail, toast } from './support/staff';

// Step 3D: note templates, prescriptions as PDF and the optional DICOM viewer (fake data only).
// The file name sorts after staff-roles, whose "soon" appointment must not expire first.
test.describe.configure({ mode: 'serial' });

const REAL = 'http://localhost:5175';
const BRANCH = '10000000-0000-4000-8000-000000000001';
const ROOM = '20000000-0000-4000-8000-0000000003d1';
const FILLING = '40000000-0000-4000-8000-000000000002';
const DOCTOR = {
  id: '30000000-0000-4000-8000-0000000003d1',
  email: 'e2e.doctor3d@example.com',
  name: 'Туршилт Эмч Сараа',
};
const PATIENT = { id: '60000000-0000-4000-8000-0000000003d1', name: 'Туршилт Жортой', phone: '99003401' };
const TEMPLATE = 'Гомдол:\nШүд:\nХийсэн эмчилгээ:';

async function sql(text: string, values: unknown[] = []): Promise<void> {
  const client = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query(text, values);
  } finally {
    await client.end();
  }
}

/** A 96×96 fake X-ray: a bright disc on a dark background, 16-bit values. */
function xray(): Buffer {
  const size = 96;
  const pixels: number[] = [];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const d = Math.hypot(x - size / 2, y - size / 2);
      pixels.push(Math.max(0, Math.round(4000 - d * 90)));
    }
  }
  return Buffer.from(fakeDicom({ rows: size, cols: size, pixels }));
}

test.beforeAll(async () => {
  await sql(
    `insert into public.staff (id, email, full_name, role, branch_id) values ($1, $2, $3, 'doctor', $4)
     on conflict (id) do nothing`,
    [DOCTOR.id, DOCTOR.email, DOCTOR.name, BRANCH],
  );
  await sql(
    `insert into public.rooms (id, branch_id, name) values ($1, $2, 'Е2Е 3D өрөө') on conflict (id) do nothing`,
    [ROOM, BRANCH],
  );
  await sql(`insert into public.patients (id, full_name, phone) values ($1, $2, $3) on conflict (id) do nothing`, [
    PATIENT.id,
    PATIENT.name,
    PATIENT.phone,
  ]);
  await sql(
    `insert into public.appointments
       (id, branch_id, room_id, doctor_id, patient_id, service_id, starts_at, ends_at, status, source)
     values ('75000000-0000-4000-8000-0000000003d1', $1, $2, $3, $4, $5,
             now() - interval '1 day', now() - interval '1 day' + interval '45 minutes', 'done', 'staff')
     on conflict (id) do nothing`,
    [BRANCH, ROOM, DOCTOR.id, PATIENT.id, FILLING],
  );
  await sql(
    `insert into public.visits (id, appointment_id, patient_id, doctor_id, status, started_at, finished_at)
     values ('76000000-0000-4000-8000-0000000003d1', '75000000-0000-4000-8000-0000000003d1', $1, $2, 'done',
             now() - interval '1 day', now() - interval '1 day' + interval '45 minutes')
     on conflict (id) do nothing`,
    [PATIENT.id, DOCTOR.id],
  );
});

test.afterAll(async () => {
  // Other specs share this database: back to the defaults.
  await sql(`update public.settings set dicom_enabled = false`);
  await sql(`update public.services set note_template = '' where id = $1`, [FILLING]);
});

async function openClinicTab(page: Page): Promise<void> {
  await rail(page).getByRole('button', { name: 'Профайл' }).click();
  await page.getByRole('tablist', { name: 'Профайл хэсгүүд' }).getByRole('tab', { name: 'Эмнэлэг' }).click();
}

async function openFiles(page: Page): Promise<void> {
  await page.goto(`${REAL}/staff#/patients/all/${PATIENT.id}`);
  await page.getByRole('tab', { name: 'Зураг, баримт' }).click();
}

/** Signs in to /doctor as the 3D doctor and collects errors. */
async function openDoctorApp(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.addInitScript((e) => localStorage.setItem('dev-auth-email', e), DOCTOR.email);
  await page.goto(`${REAL}/doctor`);
  const menu = page.getByRole('navigation', { name: 'Цэс' });
  await menu.getByRole('button', { name: 'Өвчтөн' }).click();
  await page.getByRole('searchbox', { name: 'Өвчтөн хайх' }).fill('Жортой');
  await page
    .getByTestId('patient-list')
    .getByRole('button', { name: new RegExp(PATIENT.name) })
    .click();
  await page.getByRole('tab', { name: 'Үзлэг' }).click();
  await page.getByRole('button', { name: /Шүдний ломбо/ }).click();
  await expect(page.getByTestId('prescriptions')).toBeVisible();
  return errors;
}

test('DICOM унтраалттай үед .dcm файлыг ойлгомжтой татгалзана', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await openFiles(page);
  const files = page.getByTestId('patient-files');
  await expect(files).toContainText('JPG, PNG, PDF, 20MB');
  await files
    .getByLabel('Файл сонгох')
    .setInputFiles({ name: 'xray.dcm', mimeType: 'application/dicom', buffer: xray() });
  await expect(files).toContainText('Зөвхөн JPG, PNG эсвэл PDF файл оруулна уу.');
  expect(errors.filter((e) => !e.includes('400'))).toEqual([]);
  expect(errors).toContain(`400 /api/patients/${PATIENT.id}/files`);
});

test('админ үйлчилгээний тэмдэглэлийн загвар тохируулж, DICOM-ийг асаана', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await openClinicTab(page);
  const row = page.getByTestId('services-card').getByRole('listitem').filter({ hasText: 'Шүдний ломбо' });
  await row.getByRole('button', { name: 'Засах' }).click();
  await page.getByRole('textbox', { name: 'Тэмдэглэлийн загвар' }).fill(TEMPLATE);
  if (process.env.SCREENSHOTS)
    await page
      .getByRole('dialog')
      .screenshot({ path: 'docs/screenshots/3d/service-template-1440.jpg', quality: 70, animations: 'disabled' });
  await page.getByRole('dialog').getByRole('button', { name: 'Хадгалах' }).click();
  await toast(page, 'Хадгаллаа');

  const card = page.getByTestId('dicom-card');
  const dicom = card.getByRole('switch', { name: 'DICOM файл хүлээн авч, харуулах' });
  await dicom.click();
  await toast(page, 'Хадгаллаа');
  // The toast above may still be the one from the service save: wait for the saved switch itself.
  await expect(dicom).toBeChecked();
  if (process.env.SCREENSHOTS)
    await card.screenshot({ path: 'docs/screenshots/3d/dicom-switch-1440.jpg', quality: 70, animations: 'disabled' });
  expect(errors).toEqual([]);
});

test('асаасны дараа DICOM рентгенийг оруулж, тод, контрастаар харна', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = await openAs(page, 'admin');
  await openFiles(page);
  const files = page.getByTestId('patient-files');
  await expect(files).toContainText('JPG, PNG, PDF, DICOM');
  await files
    .getByLabel('Файл сонгох')
    .setInputFiles({ name: 'xray-46.dcm', mimeType: 'application/dicom', buffer: xray() });
  await toast(page, /Файл нэмлээ/);
  const row = page.getByTestId('file-row').filter({ hasText: 'xray-46.dcm' });
  await expect(row).toContainText('🩻');
  await row.getByRole('button', { name: 'Харах' }).click();
  const view = page.getByTestId('dicom-view');
  await expect(view.getByLabel('Рентген зураг')).toBeVisible();
  await view.getByRole('slider', { name: 'Тод' }).fill('1500');
  if (process.env.SCREENSHOTS)
    await page
      .getByRole('dialog')
      .screenshot({ path: 'docs/screenshots/3d/dicom-view-1440.jpg', quality: 70, animations: 'disabled' });
  expect(errors).toEqual([]);
});

test('эмч загвар оруулж, өөрийн загвар болгоно; жор бичиж PDF татаж, хүчингүй болгоно', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await openDoctorApp(page);
  await page.getByRole('button', { name: 'Загвар оруулах' }).click();
  const note = page.getByRole('textbox', { name: /Дотоод тэмдэглэл/ });
  await expect(note).toHaveValue(TEMPLATE);
  await note.fill(`${TEMPLATE}\nТэмдэглэл: хүйтэнд мэдрэг`);
  await page.getByRole('button', { name: 'Миний загвар болгох' }).click();
  await expect(page.getByTestId('note-template')).toContainText('Таны загвар хадгалагдлаа.');

  const rx = page.getByTestId('prescriptions');
  await rx.getByRole('button', { name: 'Жор бичих' }).click();
  await rx.getByRole('button', { name: 'Жор хадгалах' }).click();
  await expect(rx).toContainText('Эмийн нэрээ бичнэ үү.');
  await rx.getByRole('textbox', { name: 'Эмийн нэр 1' }).fill('Ибупрофен 400мг');
  await expect(rx).not.toContainText('Эмийн нэрээ бичнэ үү.');
  await rx.getByRole('textbox', { name: 'Тун 1' }).fill('1 шахмал');
  await rx.getByRole('textbox', { name: 'Хэрэглэх заавар 1' }).fill('Өвдвөл, өдөрт 3 хүртэл удаа');
  await rx.getByRole('button', { name: '+ Эм нэмэх' }).click();
  await rx.getByRole('textbox', { name: 'Эмийн нэр 2' }).fill('Хлоргексидин 0.05% зайлагч');
  await rx.getByRole('textbox', { name: 'Хэрэглэх заавар 2' }).fill('Өглөө, орой зайлна, 7 хоног');
  if (process.env.SCREENSHOTS)
    await page.screenshot({
      path: 'docs/screenshots/3d/rx-form-390-light.jpg',
      quality: 70,
      fullPage: true,
      animations: 'disabled',
    });
  await rx.getByRole('button', { name: 'Жор хадгалах' }).click();
  const saved = rx.getByTestId('prescription').first();
  await expect(saved).toContainText('Ибупрофен 400мг, Хлоргексидин 0.05% зайлагч');

  const download = page.waitForEvent('download');
  await saved.getByRole('button', { name: 'PDF татах' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('jor.pdf');
  if (process.env.SCREENSHOTS)
    await rx.screenshot({ path: 'docs/screenshots/3d/rx-list-390-light.jpg', quality: 70, animations: 'disabled' });

  await saved.getByRole('button', { name: 'Хүчингүй болгох' }).click();
  await saved.getByRole('textbox', { name: 'Хүчингүй болгох шалтгаан' }).fill('Тун буруу бичсэн');
  await saved.getByRole('button', { name: 'Хүчингүй болгох' }).click();
  await expect(saved).toContainText('Хүчингүй: Тун буруу бичсэн');
  await expect(saved.getByRole('button', { name: 'PDF татах' })).toHaveCount(0);

  // The empty prescription was refused by the server (400), as expected.
  expect(errors.filter((e) => !e.includes('400'))).toEqual([]);
});

test('эмчийн өөрийн загвар, хүчингүй жор дахин нээхэд хадгалагдсан байна (харанхуй)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await openDoctorApp(page);
  await expect(page.getByTestId('prescription').first()).toContainText('Хүчингүй: Тун буруу бичсэн');
  await page.getByRole('textbox', { name: /Дотоод тэмдэглэл/ }).fill('');
  await page.getByRole('button', { name: 'Загвар оруулах' }).click();
  await expect(page.getByRole('textbox', { name: /Дотоод тэмдэглэл/ })).toHaveValue(/хүйтэнд мэдрэг/);
  if (process.env.SCREENSHOTS)
    await page.screenshot({
      path: 'docs/screenshots/3d/visit-390-dark.jpg',
      quality: 70,
      fullPage: true,
      animations: 'disabled',
    });
  expect(errors).toEqual([]);
});
