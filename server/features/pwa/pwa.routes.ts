import { Router } from 'express';
import type { AppDeps } from '../../app';
import { handle } from '../../lib/http';
import type { createClinicInfo } from '../clinic/clinic.service';
import { getSettings } from '../settings/settings.repository';
import { createIconService, iconVersion } from './icons';
import { buildManifest } from './manifest';
import { ICON_SIZES, PWA_AREAS, type IconSize, type PwaArea } from './pwa-areas';
import { serviceWorkerSource } from './service-worker';

/** Changes on every deploy so installed apps pick up the new shell. */
const SHELL_VERSION = (process.env.RENDER_GIT_COMMIT || Date.now().toString(36)).slice(0, 12);

/** /<area>/manifest.webmanifest, /<area>/icons/<size>.png and /<area>/sw.js for each installable area. */
export function pwaRoutes(
  deps: AppDeps,
  clinic: ReturnType<typeof createClinicInfo>,
  areas: PwaArea[] = PWA_AREAS,
): Router {
  const r = Router();
  const icon = createIconService(deps.storage);

  for (const area of areas) {
    r.get(
      `${area.path}/manifest.webmanifest`,
      handle(async (_req, res) => {
        const [info, settings] = await Promise.all([clinic.get(), getSettings(deps.db)]);
        res.set('Cache-Control', 'no-cache');
        res.type('application/manifest+json');
        res.send(JSON.stringify(buildManifest(info.name, area, iconVersion(settings.clinicLogo))));
      }),
    );

    r.get(
      `${area.path}/icons/:size.png`,
      handle(async (req, res) => {
        const size = Number(req.params.size) as IconSize;
        if (!ICON_SIZES.includes(size)) {
          res.status(404).json({ code: 'not_found', message: 'Ийм хэмжээтэй дүрс алга.' });
          return;
        }
        const settings = await getSettings(deps.db);
        res.set('Cache-Control', 'public, max-age=86400');
        res.type('image/png');
        res.send(await icon(settings.clinicLogo, size));
      }),
    );

    r.get(`${area.path}/sw.js`, (_req, res) => {
      res.set('Cache-Control', 'no-cache');
      res.set('Service-Worker-Allowed', area.path);
      res.type('application/javascript');
      res.send(serviceWorkerSource(area, SHELL_VERSION));
    });
  }
  return r;
}
