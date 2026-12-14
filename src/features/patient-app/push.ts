/** Browser side of web push for /app. The server never sends a payload (see the service worker). */

export const isIos = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent);
export const isInstalled = (): boolean => window.matchMedia?.('(display-mode: standalone)').matches ?? false;

/** Push works in this browser now. On iPhone only inside the installed app. */
export function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replaceAll('-', '+').replaceAll('_', '/');
  const raw = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/app');
  return existing ?? navigator.serviceWorker.register('/app/sw.js', { scope: '/app' });
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration('/app');
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export type SubscribeResult = { ok: true; subscription: PushSubscriptionJSON } | { ok: false; reason: 'denied' };

export async function subscribe(publicKey: string): Promise<SubscribeResult> {
  if ((await Notification.requestPermission()) !== 'granted') return { ok: false, reason: 'denied' };
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  return { ok: true, subscription: sub.toJSON() };
}
