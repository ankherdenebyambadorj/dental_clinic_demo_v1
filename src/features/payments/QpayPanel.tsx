import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { money } from '../../lib/format';

export type QpayCharge = {
  id: string;
  amount: number;
  status: 'pending' | 'paid' | 'review' | 'cancelled';
  qrDataUrl?: string;
};
type Status = { charge: QpayCharge; balance: number };

const POLL_MS = 4_000;

/**
 * QPay QR for an invoice: made on open, then the status is checked every few seconds
 * until QPay confirms. Used by reception (staff web) and by the patient (/app).
 */
export function QpayPanel(props: {
  create: () => Promise<{ charge: QpayCharge }>;
  status: (id: string) => Promise<Status>;
  onPaid: () => void;
}) {
  const [charge, setCharge] = useState<QpayCharge | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<QpayCharge['status']>('pending');

  // Exactly one QR per open, even when React runs the effect twice (development): a second QR
  // would cancel the first on the server, and the one on screen could be the cancelled one.
  const creating = useRef<Promise<{ charge: QpayCharge }> | null>(null);

  useEffect(() => {
    let alive = true;
    creating.current ??= props.create();
    creating.current
      .then((r) => alive && setCharge(r.charge))
      .catch((err: unknown) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
    // Made once per open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!charge || state !== 'pending') return;
    const timer = setInterval(() => {
      props
        .status(charge.id)
        .then((s) => {
          setState(s.charge.status);
          if (s.charge.status === 'paid') props.onPaid();
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charge, state]);

  if (error) return <p className="note-bad text-sm">{error}</p>;
  if (!charge) return <p className="muted text-sm">QR бэлдэж байна…</p>;
  return (
    <div className="flex flex-col items-center gap-3 text-center" data-testid="qpay-panel" data-status={state}>
      {state === 'paid' ? (
        <p className="pill pill-ok text-base" role="status">
          Төлбөр орлоо. Баярлалаа!
        </p>
      ) : state === 'review' ? (
        <p className="note-bad text-sm" role="status">
          Төлбөр орсон боловч дүн таарахгүй байна. Ресепшн шалгаж холбогдоно.
        </p>
      ) : (
        <>
          <img src={charge.qrDataUrl} alt="QPay QR код" className="h-56 w-56 rounded-2xl bg-white p-2" />
          <p className="text-2xl font-extrabold">{money(charge.amount)}</p>
          <p className="muted text-sm">Банкны аппаараа QR-ыг уншуулна уу. Төлбөр ормогц энд автоматаар харагдана.</p>
          {import.meta.env.DEV && (
            <button
              type="button"
              className="btn2 btn-sm"
              onClick={() =>
                void api<{ status: QpayCharge['status'] }>(`/dev/qpay/${charge.id}/pay`, { body: {} }).then((r) => {
                  // The server's answer, not a guess: a cancelled QR goes to review, not paid.
                  setState(r.status);
                  if (r.status === 'paid') props.onPaid();
                })
              }
            >
              Туршилтын төлбөр (зөвхөн хөгжүүлэлтэд)
            </button>
          )}
        </>
      )}
    </div>
  );
}
