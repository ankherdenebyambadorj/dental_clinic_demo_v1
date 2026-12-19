import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { money } from '../../lib/format';
import type { DayAppointment } from '../../lib/types';
import { Button, Dialog, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { DESK_METHODS, finishBody, type DeskMethod } from './finishPayment';

type Result = { payment: { amount: number } | null; balance: number };

/**
 * Reception finishes a treatment: the invoice total is prefilled; Бэлэн, Карт or Данс records the payment
 * at once (part of it is fine), «Дараа төлнө» leaves the whole amount as a balance.
 */
export function FinishDialog(props: { appt: DayAppointment; onClose: () => void; onDone: (text: string) => void }) {
  const { token } = useStaff();
  const { appt } = props;
  const total = appt.price;
  const [method, setMethod] = useState<DeskMethod | null>(null);
  const [amount, setAmount] = useState(String(total));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (later: boolean) => {
    const built = finishBody(later || total === 0 ? 'later' : { method, amount }, total);
    if (built.error) return setError(built.error);
    setBusy(true);
    setError(null);
    try {
      const res = await api<Result>(`/visits/${appt.visitId}/finish`, { token, body: built.body });
      props.onDone(
        res.payment
          ? `Эмчилгээ дууслаа. ${money(res.payment.amount)} төлбөр авлаа${res.balance > 0 ? `, үлдэгдэл ${money(res.balance)}` : ''}.`
          : total > 0
            ? `Эмчилгээ дууслаа. ${money(res.balance)} үлдэгдэлтэй.`
            : 'Эмчилгээ дууслаа.',
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title="Эмчилгээ дуусгах" onClose={props.onClose}>
      <div className="flex flex-col gap-3" data-testid="finish-dialog">
        <p>
          <b>{appt.patientName}</b> · {appt.serviceName}
        </p>
        {total === 0 ? (
          <p className="muted text-sm">Үнэгүй үйлчилгээ тул нэхэмжлэх үүсэхгүй.</p>
        ) : (
          <>
            <p className="text-lg font-extrabold">Нэхэмжлэх: {money(total)}</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Төлбөрийн хэлбэр">
              {DESK_METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={method === m.id}
                  className={method === m.id ? 'btn btn-sm' : 'btn2 btn-sm'}
                  onClick={() => setMethod(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <Field label="Авах дүн" hint="Хэсэгчлэн төлж болно; үлдэгдэл нэхэмжлэх дээр үлдэнэ">
              <TextInput value={amount} onChange={setAmount} inputMode="numeric" ariaLabel="Авах дүн" />
            </Field>
          </>
        )}
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap justify-end gap-2">
          {total > 0 && (
            <Button variant="ghost" disabled={busy} onClick={() => void send(true)}>
              Дараа төлнө
            </Button>
          )}
          <Button disabled={busy} onClick={() => void send(false)}>
            {total > 0 ? 'Төлбөр авч дуусгах' : 'Дуусгах'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
