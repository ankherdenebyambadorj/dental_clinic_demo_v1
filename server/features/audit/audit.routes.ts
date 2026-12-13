import { desc, eq, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { auditLog, staff } from '../../db/schema';
import { handle } from '../../lib/http';
import { parseInput } from '../../lib/validate';
import { requireStaff } from '../auth/auth.middleware';
import { isImportant } from './important';

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(300).default(100),
  important: z.enum(['1', '0']).optional(),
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
          actorName: sql<string | null>`${staff.fullName}`,
          details: auditLog.details,
          createdAt: auditLog.createdAt,
        })
        .from(auditLog)
        .leftJoin(staff, eq(staff.id, auditLog.actorId))
        .orderBy(desc(auditLog.id))
        .limit(q.limit);
      const entries = rows.map((row) => ({ ...row, important: isImportant(row.action) }));
      res.json({ entries: q.important === '1' ? entries.filter((e) => e.important) : entries });
    }),
  );
  return r;
}
