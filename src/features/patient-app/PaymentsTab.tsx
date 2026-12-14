import { HelpCircle } from 'lucide-react';
import { useState } from 'react';
import { CallReceptionButton } from './CallReception';
import { usePatient } from './context';
import { formatDate, formatMoney } from './format';
import { totalBalance } from './HomeTab';
import { NextPaymentNote } from './NextPaymentNote';
import { Button, Card, Empty, Sheet } from '../mobile/ui';

/** Balance and invoices. Payments are made at reception; there is no online payment. */
export function PaymentsTab() {
  const { data, clinic } = usePatient();
  const [howTo, setHowTo] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <h2 className="text-sm text-ink-2">Нийт үлдэгдэл</h2>
        <p className="text-3xl font-extrabold" data-testid="total-balance">
          {formatMoney(totalBalance(data.invoices))}
        </p>
      </Card>
      <Button variant="ghost" onClick={() => setHowTo(true)}>
        <HelpCircle aria-hidden className="h-4 w-4" />
        Хэрхэн төлөх вэ?
      </Button>
      {data.invoices.length === 0 && <Empty text="Нэхэмжлэх алга." />}
      {data.invoices.map((i) => (
        <Card key={i.id} testId="invoice">
          <div className="flex items-center justify-between">
            <p className="font-extrabold">{formatDate(i.createdAt)}</p>
            <span className={`pill ${i.balance > 0 ? 'pill-warn' : 'pill-ok'}`}>
              {i.balance > 0 ? 'Үлдэгдэлтэй' : 'Төлөгдсөн'}
            </span>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-1 text-sm">
            <dt className="text-ink-2">Нийт</dt>
            <dd className="text-right">{formatMoney(i.total)}</dd>
            <dt className="text-ink-2">Төлсөн</dt>
            <dd className="text-right">{formatMoney(i.paid - i.refunded)}</dd>
            <dt className="text-ink-2">Үлдэгдэл</dt>
            <dd className="text-right font-extrabold">{formatMoney(Math.max(i.balance, 0))}</dd>
          </dl>
          {i.nextPayment && i.balance > 0 && <NextPaymentNote payment={i.nextPayment} />}
        </Card>
      ))}
      {howTo && (
        <Sheet title="Хэрхэн төлөх вэ?" onClose={() => setHowTo(false)}>
          <ul className="mb-4 flex list-disc flex-col gap-2 pl-5">
            {data.rules.howToPay.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <CallReceptionButton clinic={clinic} />
        </Sheet>
      )}
    </div>
  );
}
