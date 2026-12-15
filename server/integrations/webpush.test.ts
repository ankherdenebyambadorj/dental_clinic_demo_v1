import { createPublicKey, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { generateVapidKeys, vapidJwt } from './webpush';

describe('Web push VAPID', () => {
  it('түлхүүрийн хос P-256 хэлбэртэй, JWT гарын үсэг нийтийн түлхүүрээр шалгагдана', () => {
    const keys = generateVapidKeys();
    const point = Buffer.from(keys.publicKey, 'base64url');
    expect(point).toHaveLength(65);
    expect(point[0]).toBe(4);
    const jwt = vapidJwt({
      audience: 'https://push.example.com',
      subject: 'mailto:owner@example.com',
      now: new Date('2026-12-14T00:00:00Z'),
      ...keys,
    });
    const [h, c, s] = jwt.split('.');
    expect(JSON.parse(Buffer.from(c, 'base64url').toString())).toMatchObject({ aud: 'https://push.example.com' });
    const pub = createPublicKey({
      format: 'jwk',
      key: {
        kty: 'EC',
        crv: 'P-256',
        x: point.subarray(1, 33).toString('base64url'),
        y: point.subarray(33, 65).toString('base64url'),
      },
    });
    const ok = verify(
      'sha256',
      Buffer.from(`${h}.${c}`),
      { key: pub, dsaEncoding: 'ieee-p1363' },
      Buffer.from(s, 'base64url'),
    );
    expect(ok).toBe(true);
  });

  it('өөр түлхүүрээр шалгавал гарын үсэг таарахгүй', () => {
    const a = generateVapidKeys();
    const b = generateVapidKeys();
    const jwt = vapidJwt({
      audience: 'https://push.example.com',
      subject: 'mailto:x@example.com',
      now: new Date(),
      ...a,
    });
    const [h, c, s] = jwt.split('.');
    const point = Buffer.from(b.publicKey, 'base64url');
    const pub = createPublicKey({
      format: 'jwk',
      key: {
        kty: 'EC',
        crv: 'P-256',
        x: point.subarray(1, 33).toString('base64url'),
        y: point.subarray(33, 65).toString('base64url'),
      },
    });
    expect(
      verify('sha256', Buffer.from(`${h}.${c}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')),
    ).toBe(false);
  });
});
