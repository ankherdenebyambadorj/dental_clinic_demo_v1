import { createPrivateKey, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';

export interface PushTarget {
  endpoint: string;
}

/**
 * Web push. No payload is sent: the service worker shows a fixed, general text, so no
 * appointment or medical detail ever passes through the browser vendor's push service.
 */
export interface PushGateway {
  readonly kind: 'fake' | 'vapid';
  /** Public key the browser subscribes with (base64url, uncompressed P-256 point). */
  readonly publicKey: string;
  /** `gone` means the subscription no longer exists and should be removed. */
  send(target: PushTarget): Promise<{ ok: boolean; gone: boolean }>;
}

const b64url = (buf: Buffer) => buf.toString('base64url');

/** A fresh key pair as base64url strings (public: 65-byte point, private: 32-byte scalar). */
export function generateVapidKeys(): { publicKey: string; privateKey: string } {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pub = publicKey.export({ format: 'jwk' });
  const priv = privateKey.export({ format: 'jwk' });
  const point = Buffer.concat([
    Buffer.from([4]),
    Buffer.from(pub.x ?? '', 'base64url'),
    Buffer.from(pub.y ?? '', 'base64url'),
  ]);
  return { publicKey: b64url(point), privateKey: priv.d ?? '' };
}

function vapidKey(publicKey: string, privateKey: string): KeyObject {
  const point = Buffer.from(publicKey, 'base64url');
  return createPrivateKey({
    format: 'jwk',
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: b64url(point.subarray(1, 33)),
      y: b64url(point.subarray(33, 65)),
      d: privateKey,
    },
  });
}

/** The VAPID JWT (RFC 8292) for one push service origin, valid 12 hours. */
export function vapidJwt(input: {
  audience: string;
  subject: string;
  publicKey: string;
  privateKey: string;
  now: Date;
}) {
  const header = b64url(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(
    Buffer.from(
      JSON.stringify({
        aud: input.audience,
        exp: Math.floor(input.now.getTime() / 1000) + 12 * 3600,
        sub: input.subject,
      }),
    ),
  );
  const data = `${header}.${claims}`;
  const signature = sign('sha256', Buffer.from(data), {
    key: vapidKey(input.publicKey, input.privateKey),
    dsaEncoding: 'ieee-p1363',
  });
  return `${data}.${b64url(signature)}`;
}

export class VapidPushGateway implements PushGateway {
  readonly kind = 'vapid' as const;
  constructor(private readonly config: { publicKey: string; privateKey: string; subject: string }) {}
  get publicKey() {
    return this.config.publicKey;
  }

  async send(target: PushTarget) {
    const jwt = vapidJwt({ audience: new URL(target.endpoint).origin, now: new Date(), ...this.config });
    const res = await fetch(target.endpoint, {
      method: 'POST',
      headers: {
        TTL: '3600',
        Urgency: 'normal',
        Authorization: `vapid t=${jwt}, k=${this.config.publicKey}`,
        'Content-Length': '0',
      },
    });
    return { ok: res.ok, gone: res.status === 404 || res.status === 410 };
  }
}

/** Development and tests: records what would be sent. */
export class FakePushGateway implements PushGateway {
  readonly kind = 'fake' as const;
  readonly publicKey = generateVapidKeys().publicKey;
  readonly sent: string[] = [];
  readonly gone = new Set<string>();
  async send(target: PushTarget) {
    if (this.gone.has(target.endpoint)) return { ok: false, gone: true };
    this.sent.push(target.endpoint);
    return { ok: true, gone: false };
  }
}

export const PUSH_SECRETS = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'] as const;

export function pushFromEnv(env: NodeJS.ProcessEnv, production: boolean): PushGateway | null {
  const value = (name: string) => env[name]?.trim() || '';
  if (PUSH_SECRETS.every((n) => value(n))) {
    return new VapidPushGateway({
      publicKey: value('VAPID_PUBLIC_KEY'),
      privateKey: value('VAPID_PRIVATE_KEY'),
      subject: value('VAPID_SUBJECT'),
    });
  }
  return production ? null : new FakePushGateway();
}
