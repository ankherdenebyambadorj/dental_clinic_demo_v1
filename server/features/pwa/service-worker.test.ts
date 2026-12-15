import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { DOCTOR_AREA, PATIENT_AREA, type PwaArea } from './pwa-areas';
import { serviceWorkerSource } from './service-worker';

type Listener = (event: FakeEvent) => void;
interface FakeEvent {
  request?: { url: string; method: string; mode: string };
  respondWith(p: Promise<unknown>): void;
  waitUntil(p: Promise<unknown>): void;
}

/** Runs the worker source with fake browser APIs and returns its fetch handler. */
function loadWorker(online: boolean, area: PwaArea = PATIENT_AREA) {
  const listeners: Record<string, Listener> = {};
  const store = new Map<string, unknown>();
  const cache = {
    put: async (req: string | { url: string }, res: unknown) =>
      void store.set(typeof req === 'string' ? req : req.url, res),
    add: async (url: string) => void store.set(url, 'shell'),
  };
  const fetched: string[] = [];
  const shown: { title: string; body: string }[] = [];
  const opened: string[] = [];
  const sandbox = {
    URL,
    self: {
      location: { origin: 'https://clinic.example' },
      addEventListener: (type: string, fn: Listener) => (listeners[type] = fn),
      skipWaiting: async () => undefined,
      clients: {
        claim: async () => undefined,
        matchAll: async () => [],
        openWindow: async (url: string) => void opened.push(url),
      },
      registration: {
        showNotification: async (title: string, options: { body: string }) => void shown.push({ title, ...options }),
      },
    },
    caches: {
      open: async () => cache,
      keys: async () => [],
      delete: async () => true,
      match: async (req: string | { url: string }) =>
        store.get(typeof req === 'string' ? req : new URL(req.url).pathname === area.path ? area.path : req.url),
    },
    fetch: async (req: string | { url: string }) => {
      fetched.push(typeof req === 'string' ? req : req.url);
      if (!online) throw new TypeError('offline');
      return { ok: true, clone: () => ({ ok: true }) };
    },
  };
  vm.runInNewContext(serviceWorkerSource(area, 'test'), sandbox);
  const onFetch = (url: string, init: { method?: string; mode?: string } = {}) => {
    let responded: Promise<unknown> | null = null;
    listeners.fetch({
      request: { url, method: init.method ?? 'GET', mode: init.mode ?? 'cors' },
      respondWith: (p) => (responded = p),
      waitUntil: () => undefined,
    });
    return responded as Promise<unknown> | null;
  };
  return { onFetch, store, listeners, shown, opened };
}

describe('Service worker (сүлжээгүй горим)', () => {
  it('API, файл, бусад домэйн (X-ray холбоос) болон өөрчлөлтийг хэзээ ч кэшлэхгүй', () => {
    const { onFetch } = loadWorker(true);
    expect(onFetch('https://clinic.example/api/me/appointments')).toBeNull();
    expect(onFetch('https://clinic.example/api/me/files/1/link?mode=view')).toBeNull();
    expect(onFetch('https://project.supabase.co/storage/v1/object/sign/patient-files/x.png')).toBeNull();
    expect(onFetch('https://clinic.example/fake-storage/patient-files/x.png')).toBeNull();
    expect(onFetch('https://clinic.example/assets/index.js', { method: 'POST' })).toBeNull();
  });

  it('дэвсгэр видео, зургийг service worker кэшлэхгүй: зөвхөн энгийн HTTP кэш', async () => {
    const { onFetch, store } = loadWorker(true);
    expect(onFetch('https://clinic.example/media/bg-loop.mp4')).toBeNull();
    expect(onFetch('https://clinic.example/media/bg-loop-720.mp4')).toBeNull();
    expect(onFetch('https://clinic.example/media/bg-poster.jpg')).toBeNull();
    await new Promise((r) => setTimeout(r, 0));
    expect([...store.keys()].some((k) => k.includes('/media/'))).toBe(false);
  });

  it('аппын бүрхүүлийг (JS, дүрс) кэшлэнэ', async () => {
    const { onFetch, store } = loadWorker(true);
    await onFetch('https://clinic.example/assets/index-abc.js');
    await onFetch('https://clinic.example/app/icons/192.png?v=1');
    await new Promise((r) => setTimeout(r, 0));
    expect([...store.keys()]).toEqual(
      expect.arrayContaining([
        'https://clinic.example/assets/index-abc.js',
        'https://clinic.example/app/icons/192.png?v=1',
      ]),
    );
  });

  it('интернэтгүй үед /app хуудсыг кэшээс нээнэ', async () => {
    const { onFetch, listeners } = loadWorker(false);
    let installed: Promise<unknown> = Promise.resolve();
    listeners.install({ respondWith: () => undefined, waitUntil: (p) => (installed = p) });
    await installed;
    const res = await onFetch('https://clinic.example/app/treatment', { mode: 'navigate' });
    expect(res).toBe('shell');
  });

  it('эмчийн апп: интернэтгүй үед /doctor хуудсыг кэшээс нээж, API-г кэшлэхгүй', async () => {
    const { onFetch, listeners } = loadWorker(false, DOCTOR_AREA);
    let installed: Promise<unknown> = Promise.resolve();
    listeners.install({ respondWith: () => undefined, waitUntil: (p) => (installed = p) });
    await installed;
    expect(await onFetch('https://clinic.example/doctor/patients', { mode: 'navigate' })).toBe('shell');
    expect(onFetch('https://clinic.example/api/doctor/schedule?from=2026-12-14')).toBeNull();
    expect(onFetch('https://clinic.example/api/files/1/link?mode=view')).toBeNull();
  });

  it('өөр хэсгийн хуудсыг (вэбсайт /doctors, /application) барьж авахгүй', () => {
    const doctor = loadWorker(false, DOCTOR_AREA);
    expect(doctor.onFetch('https://clinic.example/doctors', { mode: 'navigate' })).toBeNull();
    expect(doctor.onFetch('https://clinic.example/doctorx/a', { mode: 'navigate' })).toBeNull();
    const patient = loadWorker(false);
    expect(patient.onFetch('https://clinic.example/application', { mode: 'navigate' })).toBeNull();
    expect(patient.onFetch('https://clinic.example/', { mode: 'navigate' })).toBeNull();
  });

  it('өвчтөний апп: push ирэхэд ерөнхий текст харуулж (эмнэлгийн мэдээлэлгүй), дарахад цагууд нээгдэнэ', async () => {
    const { listeners, shown, opened } = loadWorker(true);
    let done: Promise<unknown> = Promise.resolve();
    listeners.push({ respondWith: () => undefined, waitUntil: (p) => (done = p) });
    await done;
    expect(shown).toHaveLength(1);
    expect(shown[0].body).toBe('Таны эмнэлгийн цаг удахгүй. Дэлгэрэнгүйг аппаас харна уу.');
    const click = {
      notification: { close: () => undefined },
      respondWith: () => undefined,
      waitUntil: (p: Promise<unknown>) => (done = p),
    };
    listeners.notificationclick(click as unknown as FakeEvent);
    await done;
    expect(opened).toEqual(['/app/bookings']);
  });

  it('эмчийн апп push хүлээж авахгүй', () => {
    const { listeners } = loadWorker(true, DOCTOR_AREA);
    expect(listeners.push).toBeUndefined();
  });
});
