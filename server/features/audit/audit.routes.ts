import { and, asc, desc, eq, gte, like, lt, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { auditLog, patientAccounts, patients, staff } from '../../db/schema';
import { auditActionLabel } from '../../lib/audit-actions';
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

const ROLE: Record<string, string> = { admin: 'Админ', reception: 'Ресепшн', doctor: 'Эмч' };

/** Never blank: a staff member without a name shows the role and e-mail. */
function actorName(
  kind: string,
  who: { staffName: string | null; staffEmail: string | null; staffRole: string | null; patientName: string | null },
): string {
  if (kind === 'staff') {
    if (who.staffName?.trim()) return who.staffName;
    const role = (who.staffRole && ROLE[who.staffRole]) || 'Ажилтан';
    return who.staffEmail ? `${role} (${who.staffEmail})` : role;
  }
  if (kind === 'patient') return who.patientName ? `Өвчтөн: ${who.patientName}` : 'Өвчтөн';
  if (kind === 'system') return 'Систем';
  return 'Вэбсайт (нэвтрээгүй)';
}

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
          staffName: staff.fullName,
          staffEmail: staff.email,
          staffRole: staff.role,
          patientName: sql<
            string | null
          >`coalesce(nullif(${patients.fullName}, ''), nullif(${patientAccounts.fullName}, ''))`,
          details: auditLog.details,
          createdAt: auditLog.createdAt,
        })
        .from(auditLog)
        .leftJoin(staff, and(eq(auditLog.actorKind, 'staff'), eq(staff.id, auditLog.actorId)))
        .leftJoin(patientAccounts, and(eq(auditLog.actorKind, 'patient'), eq(patientAccounts.id, auditLog.actorId)))
        .leftJoin(patients, eq(patients.id, patientAccounts.patientId))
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
      const entries = rows.map(({ staffName, staffEmail, staffRole, patientName, ...row }) => ({
        ...row,
        label: auditActionLabel(row.action),
        actorName: actorName(row.actorKind, { staffName, staffEmail, staffRole, patientName }),
        important: isImportant(row.action),
      }));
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
