import { Router } from 'express';
import type { AppDeps } from '../../app';
import { handle } from '../../lib/http';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import { bellItems } from './notifications.service';

/** The bell on /staff: what is waiting for the signed-in staff member. */
export function notificationRoutes(deps: AppDeps): Router {
  const r = Router();
  r.get(
    '/notifications',
    requireStaff(),
    handle(async (req, res) => {
      res.json({ items: await bellItems(deps.db, deps.clock.now(), currentStaff(req)) });
    }),
  );
  return r;
}
