import { and, eq } from 'drizzle-orm';
import type { Db, Executor } from '../../db/client';
import { doctorNoteTemplates, services } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';

/** The clinic's template for a service and this doctor's own version; `text` is what the doctor uses. */
export async function noteTemplate(db: Executor, doctorId: string, serviceId: string) {
  const [service] = await db.select({ text: services.noteTemplate }).from(services).where(eq(services.id, serviceId));
  if (!service) throw notFound('Үйлчилгээ олдсонгүй.');
  const [mine] = await db
    .select({ text: doctorNoteTemplates.text })
    .from(doctorNoteTemplates)
    .where(and(eq(doctorNoteTemplates.doctorId, doctorId), eq(doctorNoteTemplates.serviceId, serviceId)));
  return { service: service.text, mine: mine?.text ?? null, text: mine?.text ?? service.text };
}

/** A doctor's own version; an empty text goes back to the clinic's template. */
export async function setMyTemplate(db: Db, actor: StaffRow, serviceId: string, text: string, now: Date) {
  return db.transaction(async (tx) => {
    const [service] = await tx.select({ id: services.id }).from(services).where(eq(services.id, serviceId));
    if (!service) throw notFound('Үйлчилгээ олдсонгүй.');
    const key = and(eq(doctorNoteTemplates.doctorId, actor.id), eq(doctorNoteTemplates.serviceId, serviceId));
    if (text) {
      await tx
        .insert(doctorNoteTemplates)
        .values({ doctorId: actor.id, serviceId, text, updatedAt: now })
        .onConflictDoUpdate({
          target: [doctorNoteTemplates.doctorId, doctorNoteTemplates.serviceId],
          set: { text, updatedAt: now },
        });
    } else {
      await tx.delete(doctorNoteTemplates).where(key);
    }
    await writeAudit(tx, { kind: 'staff', id: actor.id }, 'note_template.set', 'service', serviceId, {
      own: text.length > 0,
    });
    return noteTemplate(tx, actor.id, serviceId);
  });
}
