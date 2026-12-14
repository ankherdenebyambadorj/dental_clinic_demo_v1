import { randomUUID } from 'node:crypto';

/** QPay (the Mongolian QR payment service), reduced to what the clinic needs. */
export interface QpayGateway {
  readonly kind: 'fake' | 'qpay';
  /** Creates a QPay invoice. `callbackUrl` is where QPay announces the payment. */
  createInvoice(input: { amount: number; reference: string; description: string; callbackUrl: string }): Promise<{
    qpayInvoiceId: string;
    qrText: string;
  }>;
  /** Asks QPay whether the invoice is paid. A callback is never trusted without this check. */
  checkPayment(qpayInvoiceId: string): Promise<{ paid: boolean; amount: number }>;
}

/** Development and tests: nothing leaves the server. `markPaid` plays the customer's bank app. */
export class FakeQpayGateway implements QpayGateway {
  readonly kind = 'fake' as const;
  readonly invoices = new Map<string, { amount: number; paidAmount: number; callbackUrl: string }>();

  async createInvoice(input: { amount: number; callbackUrl: string }) {
    const qpayInvoiceId = `fake-${randomUUID()}`;
    this.invoices.set(qpayInvoiceId, { amount: input.amount, paidAmount: 0, callbackUrl: input.callbackUrl });
    return { qpayInvoiceId, qrText: `FAKE-QPAY:${qpayInvoiceId}:${input.amount}` };
  }

  async checkPayment(qpayInvoiceId: string) {
    const row = this.invoices.get(qpayInvoiceId);
    return { paid: Boolean(row && row.paidAmount > 0), amount: row?.paidAmount ?? 0 };
  }

  /** Marks a fake invoice paid (the full amount unless given) and returns its callback URL. */
  markPaid(qpayInvoiceId: string, amount?: number): string | null {
    const row = this.invoices.get(qpayInvoiceId);
    if (!row) return null;
    row.paidAmount = amount ?? row.amount;
    return row.callbackUrl;
  }
}

export interface QpayConfig {
  baseUrl: string;
  username: string;
  password: string;
  invoiceCode: string;
}

/** QPay merchant API v2. Used only when every QPAY_* variable is set. */
export class HttpQpayGateway implements QpayGateway {
  readonly kind = 'qpay' as const;
  private token: { value: string; until: number } | null = null;

  constructor(private readonly config: QpayConfig) {}

  private async auth(): Promise<string> {
    if (this.token && this.token.until > Date.now()) return this.token.value;
    const basic = Buffer.from(`${this.config.username}:${this.config.password}`).toString('base64');
    const res = await fetch(`${this.config.baseUrl}/v2/auth/token`, {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}` },
    });
    if (!res.ok) throw new Error(`qpay auth failed: ${res.status}`);
    const body = (await res.json()) as { access_token: string; expires_in?: number };
    this.token = { value: body.access_token, until: Date.now() + Math.max(60, (body.expires_in ?? 3600) - 60) * 1000 };
    return body.access_token;
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(`${this.config.baseUrl}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await this.auth()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`qpay ${path} failed: ${res.status}`);
    return (await res.json()) as T;
  }

  async createInvoice(input: { amount: number; reference: string; description: string; callbackUrl: string }) {
    const body = await this.post<{ invoice_id: string; qr_text: string }>('/v2/invoice', {
      invoice_code: this.config.invoiceCode,
      sender_invoice_no: input.reference,
      invoice_receiver_code: 'terminal',
      invoice_description: input.description,
      amount: input.amount,
      callback_url: input.callbackUrl,
    });
    return { qpayInvoiceId: body.invoice_id, qrText: body.qr_text };
  }

  async checkPayment(qpayInvoiceId: string) {
    const body = await this.post<{ count: number; paid_amount?: number; rows?: { payment_status: string }[] }>(
      '/v2/payment/check',
      { object_type: 'INVOICE', object_id: qpayInvoiceId, offset: { page_number: 1, page_limit: 100 } },
    );
    const paid = (body.rows ?? []).some((r) => r.payment_status === 'PAID');
    return { paid, amount: paid ? (body.paid_amount ?? 0) : 0 };
  }
}

export const QPAY_SECRETS = ['QPAY_USERNAME', 'QPAY_PASSWORD', 'QPAY_INVOICE_CODE'] as const;

/** The real gateway when its keys are set; otherwise the fake (development) or null (production: QPay unavailable). */
export function qpayFromEnv(env: NodeJS.ProcessEnv, production: boolean): QpayGateway | null {
  const value = (name: string) => env[name]?.trim() || '';
  if (QPAY_SECRETS.every((n) => value(n))) {
    return new HttpQpayGateway({
      baseUrl: value('QPAY_BASE_URL') || 'https://merchant.qpay.mn',
      username: value('QPAY_USERNAME'),
      password: value('QPAY_PASSWORD'),
      invoiceCode: value('QPAY_INVOICE_CODE'),
    });
  }
  return production ? null : new FakeQpayGateway();
}
