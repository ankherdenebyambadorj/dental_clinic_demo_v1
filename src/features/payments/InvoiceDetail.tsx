import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { dateTime, money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Chip, Dialog, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { InstalmentsCard, type Instalments } from './InstalmentsCard';
import { QpayPanel } from './QpayPanel';

type Method = 'cash' | 'card' | 'transfer';
const METHOD_LABELS: Record<Method, string> = { cash: 'Бэлэн', card: 'Карт', transfer: 'Данс' };
const PAID_WITH: Record<string, string> = { ...METHOD_LABELS, qpay: 'QPay' };

interface Summary {
  invoice: { id: string; patientId: string; total: number; createdAt: string; voidedAt: string | null };
  patientName: string;
  serviceName: string;
  paid: number;
  refunded: number;
  balance: number;
  payments: { id: string; amount: number; method: Method | 'qpay'; createdAt: string; voidedAt: string | null }[];
  refunds: { id: string; amount: number; reason: string; createdAt: string }[];
  instalments: Instalments | null;
  qpayEnabled?: boolean;
}

const digits = (v: string) => v.replace(/\D/g, '').slice(0, 9);

/** One invoice: totals, partial payments, history, and admin refund with confirmation. */
export function InvoiceDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const { token, me, go, refreshBadges } = useStaff();
  const toast = useToast();
  const data = useApi<Summary>(`/invoices/${id}`, token);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<Method>('cash');
  const [error, setError] = useState<string | null>(null);
  const [refund, setRefund] = useState<{ amount: string; reason: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState(false);
  const s = data.data;

  const pay = async () => {
    setError(null);
    setBusy(true);
    try {
      await api(`/invoices/${id}/payments`, { token, body: { amount: Number(amount), method } });
      toast(`${money(Number(amount))} төлбөр бүртгэлээ`);
      setAmount('');
      data.reload();
      refreshBadges();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const doRefund = async () => {
    if (!refund) return;
    setBusy(true);
    try {
      const res = await api<{ request?: unknown }>(`/invoices/${id}/refunds`, {
        token,
        body: { amount: Number(refund.amount), reason: refund.reason },
      });
      toast(res.request ? 'Хоёр дахь админы батламж хүлээж байна' : 'Буцаалт бүртгэлээ');
      setRefund(null);
      setConfirming(false);
      data.reload();
      refreshBadges();
    } catch (err) {
      setError(errorMessage(err));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  if (data.error) return <ErrorText>{data.error}</ErrorText>;
  if (!s) return <p>Ачаалж байна…</p>;
  const open = !s.invoice.voidedAt;
  const history = [
    ...s.payments.map((p) => ({
      id: p.id,
      at: p.createdAt,
      text: `${PAID_WITH[p.method]} · ${money(p.amount)}`,
      minus: false,
    })),
    ...s.refunds.map((r) => ({
      id: r.id,
      at: r.createdAt,
      text: `Буцаалт · ${money(r.amount)} · ${r.reason}`,
      minus: true,
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <>
      <div>
        <Button size="sm" variant="ghost" onClick={onBack}>
          ‹ Жагсаалт
        </Button>
      </div>
      <Card title={s.patientName} testId="invoice-detail">
        <p className="text-sm text-ink-2">
          {s.serviceName || 'Үйлчилгээ'} · {dateTime(s.invoice.createdAt)}
          {!open && ' · Хүчингүй'}
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ['Нийт', s.invoice.total],
            ['Төлсөн', s.paid],
            ['Буцаасан', s.refunded],
            ['Үлдэгдэл', s.balance],
          ].map(([label, v]) => (
            <div key={label} className="rounded-2xl bg-tint p-3">
              <dt className="text-xs text-ink-2">{label}</dt>
              <dd className="text-lg font-extrabold">{money(Number(v))}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3">
          <Button size="sm" variant="ghost" onClick={() => go('patients', 'all', s.invoice.patientId)}>
            Өвчтөний карт
          </Button>
        </div>
      </Card>
      {open && s.balance > 0 && (
        <Card title="Төлбөр авах" testId="payment-form">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Дүн (₮)">
              <TextInput
                value={amount}
                onChange={(v) => setAmount(digits(v))}
                inputMode="numeric"
                ariaLabel="Төлөх дүн"
                placeholder={String(s.balance)}
              />
            </Field>
            <div className="flex gap-2" role="group" aria-label="Төлбөрийн хэлбэр">
              {(Object.keys(METHOD_LABELS) as Method[]).map((m) => (
                <Chip key={m} active={method === m} onClick={() => setMethod(m)}>
                  {METHOD_LABELS[m]}
                </Chip>
              ))}
            </div>
            {/* Until the invoice has loaded again after a payment, the balance shown is the old one. */}
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || data.loading}
              onClick={() => setAmount(String(s.balance))}
            >
              Бүтэн
            </Button>
            <Button disabled={!amount || busy || data.loading} onClick={() => void pay()}>
              Төлбөр бүртгэх
            </Button>
            {s.qpayEnabled && (
              <Button variant="ghost" onClick={() => setQr(true)}>
                QPay QR
              </Button>
            )}
          </div>
          <ErrorText>{error}</ErrorText>
        </Card>
      )}
      {open && (
        <InstalmentsCard invoiceId={id} balance={s.balance} instalments={s.instalments} onChanged={data.reload} />
      )}
      <Card title="Түүх" testId="payment-history">
        {history.length === 0 && <p className="text-sm">Төлбөр хийгдээгүй.</p>}
        <ul className="flex flex-col gap-2">
          {history.map((h) => (
            <li key={h.id} className={`rounded-2xl p-3 text-sm ${h.minus ? 'bg-bad-bg text-bad-fg' : 'glass-item'}`}>
              {dateTime(h.at)} · {h.text}
            </li>
          ))}
        </ul>
        {me.role === 'admin' && open && s.paid - s.refunded > 0 && (
          <div className="mt-3">
            <Button size="sm" variant="danger" onClick={() => setRefund({ amount: '', reason: '' })}>
              Буцаалт хийх
            </Button>
          </div>
        )}
      </Card>
      {refund && (
        <Dialog title="Буцаалт" onClose={() => (setRefund(null), setConfirming(false))}>
          {!confirming ? (
            <div className="flex flex-col gap-3">
              <Field label={`Дүн (${money(s.paid - s.refunded)} хүртэл)`}>
                <TextInput
                  value={refund.amount}
                  onChange={(v) => setRefund({ ...refund, amount: digits(v) })}
                  inputMode="numeric"
                  ariaLabel="Буцаах дүн"
                />
              </Field>
              <Field label="Шалтгаан">
                <TextInput
                  value={refund.reason}
                  onChange={(reason) => setRefund({ ...refund, reason })}
                  ariaLabel="Буцаалтын шалтгаан"
                />
              </Field>
              <ErrorText>{error}</ErrorText>
              <Button disabled={!refund.amount || !refund.reason.trim()} onClick={() => setConfirming(true)}>
                Үргэлжлүүлэх
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <p>
                {s.patientName}-д {money(Number(refund.amount))} буцаах уу? Энэ үйлдлийг буцаах боломжгүй.
              </p>
              <div className="flex gap-2">
                <Button variant="danger" disabled={busy} onClick={() => void doRefund()}>
                  Тийм, буцаах
                </Button>
                <Button variant="ghost" onClick={() => setConfirming(false)}>
                  Болих
                </Button>
              </div>
            </div>
          )}
        </Dialog>
      )}
      {qr && (
        <Dialog title="QPay QR" onClose={() => setQr(false)}>
          <QpayPanel
            create={() => api(`/invoices/${id}/qpay`, { token, body: {} })}
            status={(chargeId) => api(`/qpay-charges/${chargeId}`, { token })}
            onPaid={() => {
              data.reload();
              refreshBadges();
            }}
          />
        </Dialog>
      )}
    </>
  );
}
