import { and, asc, desc, eq, gte, like, lt, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { auditLog, staff } from '../../db/schema';
import { handle } from '../../lib/http';
import { dateField, idField } from '../../lib/schemas';
import { addMinutes, zonedToUtc } from '../../lib/time';
import { parseInput } from '../../lib/validate';
import { requireStaff } from '../auth/auth.middleware';
import { isImportant } from './important';

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(300).default(100),
  important: z.enum(['1', '0']).optional(),
  actorId: idField('Ажилтан').optional(),
  /** Action prefix, for example "appointment" or "payment.void". */
  action: z
    .string()
    .trim()
    .max(60)
    .regex(/^[a-z_.]*$/, { message: 'Үйлдлээ жагсаалтаас сонгоно уу.' })
    .optional(),
  from: dateField.optional(),
  to: dateField.optional(),
});

/** Admin only: the newest audit entries, with who did it and whether the action is important. */
export function auditRoutes(deps: AppDeps): Router {
  const r = Router();
  r.get(
    '/audit',
    requireStaff('audit.view'),
    handle(async (req, res) => {
      const q = parseInput(querySchema, req.query);
      const rows = await deps.db
        .select({
          id: auditLog.id,
          action: auditLog.action,
          entity: auditLog.entity,
          entityId: auditLog.entityId,
          actorKind: auditLog.actorKind,
          actorId: auditLog.actorId,
          actorName: sql<string | null>`${staff.fullName}`,
          details: auditLog.details,
          createdAt: auditLog.createdAt,
        })
        .from(auditLog)
        .leftJoin(staff, eq(staff.id, auditLog.actorId))
        .where(
          and(
            q.actorId ? eq(auditLog.actorId, q.actorId) : undefined,
            q.action ? like(auditLog.action, `${q.action}%`) : undefined,
            q.from ? gte(auditLog.createdAt, zonedToUtc(q.from, 0)) : undefined,
            q.to ? lt(auditLog.createdAt, addMinutes(zonedToUtc(q.to, 0), 24 * 60)) : undefined,
          ),
        )
        .orderBy(desc(auditLog.id))
        .limit(q.limit);
      const entries = rows.map((row) => ({ ...row, important: isImportant(row.action) }));
      res.json({ entries: q.important === '1' ? entries.filter((e) => e.important) : entries });
    }),
  );

  /** Who can be picked in the "who" filter. */
  r.get(
    '/audit/actors',
    requireStaff('audit.view'),
    handle(async (_req, res) => {
      const rows = await deps.db
        .select({ id: staff.id, name: staff.fullName, role: staff.role })
        .from(staff)
        .orderBy(asc(staff.fullName));
      res.json({ actors: rows });
    }),
  );
  return r;
}
