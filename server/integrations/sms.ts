import { randomUUID } from 'node:crypto';

/** An SMS provider, reduced to one call. Keys come from the environment only. */
export interface SmsGateway {
  readonly kind: 'fake' | 'http';
  send(to: string, text: string): Promise<{ providerId: string }>;
}

/** Development and tests: nothing leaves the server. */
export class FakeSmsGateway implements SmsGateway {
  readonly kind = 'fake' as const;
  readonly sent: { to: string; text: string }[] = [];
  async send(to: string, text: string) {
    this.sent.push({ to, text });
    return { providerId: `fake-${randomUUID()}` };
  }
}

/**
 * Any provider with a JSON HTTP API: POST SMS_API_URL with { to, from, text } and
 * "Authorization: Bearer SMS_API_KEY". Used only when both are set.
 */
export class HttpSmsGateway implements SmsGateway {
  readonly kind = 'http' as const;
  constructor(private readonly config: { url: string; key: string; sender: string }) {}

  async send(to: string, text: string) {
    const res = await fetch(this.config.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.config.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, from: this.config.sender, text }),
    });
    if (!res.ok) throw new Error(`sms send failed: ${res.status}`);
    const body = (await res.json().catch(() => ({}))) as { id?: string };
    return { providerId: body.id ?? '' };
  }
}

export const SMS_SECRETS = ['SMS_API_URL', 'SMS_API_KEY'] as const;

export function smsFromEnv(env: NodeJS.ProcessEnv, production: boolean): SmsGateway | null {
  const value = (name: string) => env[name]?.trim() || '';
  if (SMS_SECRETS.every((n) => value(n))) {
    return new HttpSmsGateway({ url: value('SMS_API_URL'), key: value('SMS_API_KEY'), sender: value('SMS_SENDER') });
  }
  return production ? null : new FakeSmsGateway();
}
