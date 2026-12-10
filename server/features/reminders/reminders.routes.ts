import { Router } from 'express';
import type { AppDeps } from '../../app';
import { handle, paramId } from '../../lib/http';
import { currentStaff, requireStaff } from '../auth/auth.middleware';
import * as service from './reminders.service';

/** Reception only: admin and doctors never get call reminders. */
export function reminderRoutes(deps: AppDeps): Router {
  const r = Router();
  const guard = requireStaff('reminders.calls');

  r.get(
    '/reminders',
    guard,
    handle(async (req, res) => {
      res.json(await service.listReminders(deps.db, deps.clock.now(), req.query.lead));
    }),
  );

  for (const what of ['called', 'snooze', 'informed'] as const) {
    r.post(
      `/appointments/:id/${what}`,
      guard,
      handle(async (req, res) => {
        const appointment = await service.mark(deps.db, deps.clock.now(), currentStaff(req), paramId(req), what);
        res.json({ appointment });
      }),
    );
  }
  return r;
}
