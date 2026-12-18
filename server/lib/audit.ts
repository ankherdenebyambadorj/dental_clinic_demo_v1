import { auditLog, type AuditActorKind } from '../db/schema';
import type { Executor } from '../db/client';
import type { AuditAction } from './audit-actions';

export interface Actor {
  kind: AuditActorKind;
  id: string | null;
}

export const PUBLIC_ACTOR: Actor = { kind: 'public', id: null };
export const SYSTEM_ACTOR: Actor = { kind: 'system', id: null };

/** Details must hold ids, times and amounts only: never names, phones or medical text. */
export async function writeAudit(
  db: Executor,
  actor: Actor,
  action: AuditAction,
  entity: string,
  entityId: string | null,
  details: Record<string, unknown> = {},
): Promise<void> {
  await db.insert(auditLog).values({ actorKind: actor.kind, actorId: actor.id, action, entity, entityId, details });
}
