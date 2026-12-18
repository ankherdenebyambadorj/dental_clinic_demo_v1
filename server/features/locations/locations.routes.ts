import { asc, eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { branches, rooms, staff } from '../../db/schema';
import { writeAudit } from '../../lib/audit';
import { badRequest, notFound } from '../../lib/errors';
import { handle, paramId } from '../../lib/http';
import { idField, optionalPhoneField, weekHoursField } from '../../lib/schemas';
import { parseInput } from '../../lib/validate';
import { currentStaff, requireStaff } from '../auth/auth.middleware';

const nameField = z
  .string({ message: 'Нэрээ оруулна уу.' })
  .trim()
  .min(1, { message: 'Нэрээ оруулна уу.' })
  .max(80, { message: 'Нэр 80 тэмдэгтээс хэтрэхгүй.' });

const branchSchema = z
  .object({
    name: nameField,
    address: z.string().trim().max(300).default(''),
    phone: optionalPhoneField.default(null),
    openingHours: weekHoursField,
    active: z.boolean().default(true),
  })
  .strict();

const roomCreateSchema = z.object({ branchId: idField('Салбар'), name: nameField }).strict();
const roomPatchSchema = z
  .object({
    name: nameField.optional(),
    active: z.boolean().optional(),
    doctorId: idField('Эмч').nullable().optional(),
  })
  .strict();

/** A room is named after an active doctor only. */
async function checkRoomDoctor(db: AppDeps['db'], doctorId: string) {
  const [row] = await db.select().from(staff).where(eq(staff.id, doctorId));
  if (!row || row.role !== 'doctor' || !row.active) {
    throw badRequest('not_a_doctor', 'Өрөөнд зөвхөн идэвхтэй эмч оноох боломжтой. Эмчээ дахин сонгоно уу.');
  }
}

/** Branches and rooms. Staff read them; only the admin adds, edits or switches them off (never deletes). */
export function locationRoutes(deps: AppDeps, onChange: () => void): Router {
  const r = Router();
  const admin = requireStaff('settings.manage');
  const audit = (actorId: string, action: string, entity: string, id: string, details: Record<string, unknown>) =>
    writeAudit(deps.db, { kind: 'staff', id: actorId }, action, entity, id, details);

  r.get(
    '/branches',
    requireStaff('catalog.view'),
    handle(async (_req, res) => {
      res.json({ branches: await deps.db.select().from(branches).orderBy(asc(branches.name)) });
    }),
  );

  r.post(
    '/branches',
    admin,
    handle(async (req, res) => {
      const input = parseInput(branchSchema, req.body);
      const [branch] = await deps.db.insert(branches).values(input).returning();
      await audit(currentStaff(req).id, 'branch.create', 'branch', branch.id, {});
      onChange();
      res.status(201).json({ branch });
    }),
  );

  r.patch(
    '/branches/:id',
    admin,
    handle(async (req, res) => {
      const input = parseInput(branchSchema.partial(), req.body);
      const [branch] = await deps.db
        .update(branches)
        .set(input)
        .where(eq(branches.id, paramId(req)))
        .returning();
      if (!branch) throw notFound('Салбар олдсонгүй.');
      await audit(currentStaff(req).id, 'branch.update', 'branch', branch.id, { fields: Object.keys(input) });
      onChange();
      res.json({ branch });
    }),
  );

  r.post(
    '/rooms',
    admin,
    handle(async (req, res) => {
      const input = parseInput(roomCreateSchema, req.body);
      const [branch] = await deps.db.select().from(branches).where(eq(branches.id, input.branchId));
      if (!branch) throw notFound('Салбар олдсонгүй.');
      const [room] = await deps.db.insert(rooms).values(input).returning();
      await audit(currentStaff(req).id, 'room.create', 'room', room.id, { branchId: input.branchId });
      res.status(201).json({ room });
    }),
  );

  r.patch(
    '/rooms/:id',
    admin,
    handle(async (req, res) => {
      const input = parseInput(roomPatchSchema, req.body);
      if (input.doctorId) await checkRoomDoctor(deps.db, input.doctorId);
      const [room] = await deps.db
        .update(rooms)
        .set(input)
        .where(eq(rooms.id, paramId(req)))
        .returning();
      if (!room) throw notFound('Өрөө олдсонгүй.');
      await audit(currentStaff(req).id, 'room.update', 'room', room.id, { fields: Object.keys(input) });
      res.json({ room });
    }),
  );
  return r;
}
