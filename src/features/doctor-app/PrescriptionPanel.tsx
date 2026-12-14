import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '../../lib/api';
import { dateTime } from '../../lib/format';
import { Button, ErrorText } from '../mobile/ui';
import { useDoctor } from './context';

type Item = { drug: string; dose: string; instructions: string };
type Prescription = {
  id: string;
  items: Item[];
  note: string;
  createdAt: string;
  voidReason: string | null;
};

const EMPTY: Item = { drug: '', dose: '', instructions: '' };
const input =
  'w-full rounded-2xl border border-white/80 bg-white/50 px-3 py-2 text-sm text-ink placeholder-ink-3 outline-none focus:border-white';

/** "Жор": write a prescription for this visit, print it as a PDF with the clinic logo, or void it with a reason. */
export function PrescriptionPanel({ visitId }: { visitId: string }) {
  const { read, change, download, canChange } = useDoctor();
  const [list, setList] = useState<Prescription[]>([]);
  const [items, setItems] = useState<Item[] | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState<{ id: string; reason: string } | null>(null);

  const load = useCallback(
    () =>
      read<{ prescriptions: Prescription[] }>(`/visits/${visitId}/prescriptions`)
        .then((r) => setList(r.prescriptions))
        .catch((err: unknown) => setError(errorMessage(err))),
    [read, visitId],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const save = () =>
    run(async () => {
      await change(`/visits/${visitId}/prescriptions`, { items: items ?? [], note });
      setItems(null);
      setNote('');
    });
  const confirmVoid = () =>
    voiding &&
    run(async () => {
      await change(`/prescriptions/${voiding.id}/void`, { reason: voiding.reason });
      setVoiding(null);
    });
  const setItem = (i: number, patch: Partial<Item>) => {
    setError(null);
    setItems((all) => (all ?? []).map((it, j) => (j === i ? { ...it, ...patch } : it)));
  };

  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-white/30 p-3" data-testid="prescriptions">
      <h3 className="font-extrabold">Жор</h3>
      <ErrorText text={error} />
      {list.map((rx) => (
        <div key={rx.id} className="rounded-2xl bg-white/45 p-3 text-sm" data-testid="prescription">
          <p className={rx.voidReason ? 'line-through opacity-60' : 'font-bold'}>
            {rx.items.map((it) => it.drug).join(', ')}
          </p>
          <p className="text-xs text-ink-2">
            {dateTime(rx.createdAt)}
            {rx.voidReason && ` · Хүчингүй: ${rx.voidReason}`}
          </p>
          {voiding?.id === rx.id ? (
            <div className="mt-2 flex flex-col gap-2">
              <input
                className={input}
                aria-label="Хүчингүй болгох шалтгаан"
                placeholder="Шалтгаан: жишээ нь буруу тун"
                maxLength={300}
                value={voiding.reason}
                onChange={(e) => setVoiding({ id: rx.id, reason: e.target.value })}
              />
              <div className="flex gap-2">
                <Button variant="danger" disabled={!canChange} onClick={() => void confirmVoid()}>
                  Хүчингүй болгох
                </Button>
                <Button variant="ghost" onClick={() => setVoiding(null)}>
                  Болих
                </Button>
              </div>
            </div>
          ) : (
            !rx.voidReason && (
              <div className="mt-2 flex gap-2">
                <Button
                  variant="ghost"
                  disabled={!canChange}
                  onClick={() => void run(() => download(`/prescriptions/${rx.id}/pdf`, 'jor.pdf'))}
                >
                  PDF татах
                </Button>
                <Button variant="ghost" disabled={!canChange} onClick={() => setVoiding({ id: rx.id, reason: '' })}>
                  Хүчингүй болгох
                </Button>
              </div>
            )
          )}
        </div>
      ))}
      {items === null ? (
        <Button variant="ghost" disabled={!canChange} onClick={() => setItems([{ ...EMPTY }])}>
          Жор бичих
        </Button>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((it, i) => (
            <div key={i} className="flex flex-col gap-1 rounded-2xl bg-white/45 p-2">
              <input
                className={input}
                aria-label={`Эмийн нэр ${i + 1}`}
                placeholder="Эмийн нэр, тун (мг)"
                maxLength={200}
                value={it.drug}
                onChange={(e) => setItem(i, { drug: e.target.value })}
              />
              <input
                className={input}
                aria-label={`Тун ${i + 1}`}
                placeholder="Нэг удаад: 1 шахмал"
                maxLength={200}
                value={it.dose}
                onChange={(e) => setItem(i, { dose: e.target.value })}
              />
              <input
                className={input}
                aria-label={`Хэрэглэх заавар ${i + 1}`}
                placeholder="Өдөрт 3 удаа, 5 хоног"
                maxLength={500}
                value={it.instructions}
                onChange={(e) => setItem(i, { instructions: e.target.value })}
              />
            </div>
          ))}
          {items.length < 20 && (
            <Button variant="ghost" onClick={() => setItems([...items, { ...EMPTY }])}>
              + Эм нэмэх
            </Button>
          )}
          <textarea
            rows={2}
            className={input}
            aria-label="Жорын тайлбар"
            placeholder="Тайлбар (заавал биш)"
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button disabled={!canChange} onClick={() => void save()}>
            Жор хадгалах
          </Button>
          <Button variant="ghost" onClick={() => setItems(null)}>
            Болих
          </Button>
        </div>
      )}
    </section>
  );
}
