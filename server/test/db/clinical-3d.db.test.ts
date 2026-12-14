import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, settings } from '../../db/schema';
import { book, seedBasics, type Basics } from '../fixtures';
import { createTestContext, localIso, resetDb } from '../harness';

const ctx = createTestContext();
afterAll(() => ctx.close());
let b: Basics;

beforeEach(async () => {
  await resetDb(ctx.db);
  ctx.clock.current = new Date(localIso('2026-12-14', '08:00'));
  b = await seedBasics(ctx);
});

/** Doctor 1 starts a visit with patient 1 at 10:00 (filling). */
async function openVisit(): Promise<string> {
  const appointmentId = await book(ctx, b, localIso('2026-12-14', '10:00'));
  ctx.clock.current = new Date(localIso('2026-12-14', '09:55'));
  await ctx.as('reception').post(`/api/appointments/${appointmentId}/arrive`);
  return (await ctx.as('doctor').post('/api/visits').send({ appointmentId })).body.visit.id as string;
}

const audits = async (action: string) => ctx.db.select().from(auditLog).where(eq(auditLog.action, action));

describe('Тэмдэглэлийн загвар (үйлчилгээ бүрт)', () => {
  it('админ үйлчилгээний загвар тохируулна; эмч өөрийн хувилбарыг засна; бусад эмчид нөлөөлөхгүй', async () => {
    const set = await ctx.as('admin').patch(`/api/services/${b.filling}`).send({ noteTemplate: 'Шүд:\nЛомбо:' });
    expect(set.status).toBe(200);
    expect((await ctx.as('reception').patch(`/api/services/${b.filling}`).send({ noteTemplate: 'x' })).status).toBe(
      403,
    );

    const first = await ctx.as('doctor').get(`/api/note-templates/${b.filling}`);
    expect(first.body).toMatchObject({ service: 'Шүд:\nЛомбо:', mine: null, text: 'Шүд:\nЛомбо:' });
    expect((await ctx.as('doctor').put(`/api/note-templates/${b.filling}`).send({ text: 'Миний загвар' })).status).toBe(
      200,
    );
    expect((await ctx.as('doctor').get(`/api/note-templates/${b.filling}`)).body.text).toBe('Миний загвар');
    expect((await ctx.as('doctor2').get(`/api/note-templates/${b.filling}`)).body.text).toBe('Шүд:\nЛомбо:');
    expect(await audits('note_template.set')).toHaveLength(1);

    const visit = await openVisit();
    expect((await ctx.as('doctor').get(`/api/visits/${visit}`)).body.noteTemplate).toBe('Миний загвар');

    expect((await ctx.as('doctor').put(`/api/note-templates/${b.filling}`).send({ text: '' })).status).toBe(200);
    expect((await ctx.as('doctor').get(`/api/note-templates/${b.filling}`)).body).toMatchObject({
      mine: null,
      text: 'Шүд:\nЛомбо:',
    });
  });

  it('ресепшн эмчийн загвар засах эрхгүй; хэт урт загвар, байхгүй үйлчилгээг татгалзана', async () => {
    expect((await ctx.as('reception').put(`/api/note-templates/${b.filling}`).send({ text: 'x' })).status).toBe(403);
    expect(
      (
        await ctx
          .as('doctor')
          .put(`/api/note-templates/${b.filling}`)
          .send({ text: 'а'.repeat(4001) })
      ).status,
    ).toBe(400);
    const missing = '00000000-0000-4000-8000-000000000999';
    expect((await ctx.as('doctor').put(`/api/note-templates/${missing}`).send({ text: 'x' })).status).toBe(404);
  });
});

describe('Жор (PDF)', () => {
  const rx = {
    items: [{ drug: 'Амоксициллин 500мг', dose: '1 капсул', instructions: 'Өдөрт 3 удаа, 5 хоног' }],
    note: '',
  };

  it('эмч өөрийн үзлэгт жор бичиж, логотой PDF татна; бүртгэл үлдэнэ', async () => {
    const logo = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#0ea5e9' } })
      .png()
      .toBuffer();
    await ctx.storage.upload('branding', 'logo/test.png', logo, 'image/png');
    await ctx.db.update(settings).set({ clinicLogo: 'logo/test.png' });
    const visit = await openVisit();
    const created = await ctx.as('doctor').post(`/api/visits/${visit}/prescriptions`).send(rx);
    expect(created.status).toBe(201);
    const id = created.body.prescription.id as string;
    const list = await ctx.as('doctor').get(`/api/visits/${visit}/prescriptions`);
    expect(list.body.prescriptions).toHaveLength(1);

    const pdf = await ctx.as('doctor').get(`/api/prescriptions/${id}/pdf`).buffer(true);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    const body = Buffer.from(pdf.body as Buffer);
    expect(body.subarray(0, 5).toString()).toBe('%PDF-');
    expect(body.toString('latin1')).toContain('/Subtype /Image');
    expect(await audits('prescription.create')).toHaveLength(1);
    expect(await audits('prescription.download')).toHaveLength(1);
  });

  it('өөр эмч, ресепшн жор бичих, татах эрхгүй; хоосон жорыг татгалзана', async () => {
    const visit = await openVisit();
    expect((await ctx.as('doctor2').post(`/api/visits/${visit}/prescriptions`).send(rx)).status).toBe(403);
    expect((await ctx.as('reception').post(`/api/visits/${visit}/prescriptions`).send(rx)).status).toBe(403);
    expect((await ctx.as('doctor').post(`/api/visits/${visit}/prescriptions`).send({ items: [] })).status).toBe(400);
    const id = (await ctx.as('doctor').post(`/api/visits/${visit}/prescriptions`).send(rx)).body.prescription.id;
    expect((await ctx.as('doctor2').get(`/api/prescriptions/${id}/pdf`)).status).toBe(403);
    expect((await ctx.as('reception').get(`/api/prescriptions/${id}/pdf`)).status).toBe(403);
    expect((await ctx.as('admin').get(`/api/prescriptions/${id}/pdf`)).status).toBe(200);
  });

  it('жорыг шалтгаантай хүчингүй болгоно; хүчингүй жорыг татахгүй', async () => {
    const visit = await openVisit();
    const id = (await ctx.as('doctor').post(`/api/visits/${visit}/prescriptions`).send(rx)).body.prescription.id;
    expect((await ctx.as('doctor').post(`/api/prescriptions/${id}/void`).send({ reason: ' ' })).status).toBe(400);
    expect((await ctx.as('doctor').post(`/api/prescriptions/${id}/void`).send({ reason: 'Буруу тун' })).status).toBe(
      200,
    );
    expect((await ctx.as('doctor').get(`/api/prescriptions/${id}/pdf`)).status).toBe(409);
    const list = await ctx.as('doctor').get(`/api/visits/${visit}/prescriptions`);
    expect(list.body.prescriptions[0]).toMatchObject({ voidReason: 'Буруу тун' });
    expect(await audits('prescription.void')).toHaveLength(1);
  });
});

describe('DICOM рентген', () => {
  const dicom = Buffer.concat([Buffer.alloc(128), Buffer.from('DICM'), Buffer.from([2, 0, 0, 0, 0x55, 0x4c, 4, 0])]);
  const upload = (token: string) =>
    ctx.as(token).post(`/api/patients/${b.patient1}/files`).attach('file', dicom, 'xray.dcm');

  it('унтраалттай үед DICOM файлыг татгалзана', async () => {
    const res = await upload('reception');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('file_type');
    expect((await ctx.as('reception').get(`/api/patients/${b.patient1}/files`)).body.dicomEnabled).toBe(false);
  });

  it('админ асаасны дараа DICOM хадгалагдана; ресепшн асаах эрхгүй', async () => {
    expect((await ctx.as('reception').patch('/api/settings').send({ dicomEnabled: true })).status).toBe(403);
    expect((await ctx.as('admin').patch('/api/settings').send({ dicomEnabled: true })).status).toBe(200);
    const res = await upload('reception');
    expect(res.status).toBe(201);
    expect(res.body.file.mimeType).toBe('application/dicom');
    // An X-ray in DICOM is not a photo: it cannot be marked "before" or "after".
    const kind = await ctx.as('admin').patch(`/api/files/${res.body.file.id}/kind`).send({ kind: 'before' });
    expect(kind.status).toBe(400);
    expect(kind.body.code).toBe('not_a_photo');
    expect((await ctx.as('reception').get(`/api/patients/${b.patient1}/files`)).body.dicomEnabled).toBe(true);
  });
});
