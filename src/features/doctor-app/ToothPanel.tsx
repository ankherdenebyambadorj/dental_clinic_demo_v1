import { useState } from 'react';
import { errorMessage } from '../../lib/api';
import { date } from '../../lib/format';
import { Button, Card, ErrorText, Sheet } from '../mobile/ui';
import { ToothChart, type ToothMark } from '../treatment/ToothChart';
import { useDoctor } from './context';
import type { ToothRecord } from './types';
import { useLive } from './useLive';

/** Common findings, one tap each; anything else can be typed. */
const CONDITIONS = ['Цоорол', 'Ломбо', 'Сувгийн эмчилгээ', 'Титэм', 'Авсан', 'Хугарсан'];
const input =
  'w-full rounded-2xl border border-white/40 bg-white/20 px-3 py-2 text-white placeholder-white/60 outline-none focus:border-white';

/** Tooth chart editor (FDI): tap a tooth to see its records and add one. */
export function ToothPanel({ patientId }: { patientId: string }) {
  const teeth = useLive<{ teeth: ToothRecord[] }>(`/patients/${patientId}/teeth`);
  const [tooth, setTooth] = useState<number | null>(null);
  const records = teeth.data?.teeth ?? [];
  const marks: Partial<Record<number, ToothMark>> = {};
  for (const r of records) marks[r.tooth] = 'done';

  return (
    <Card>
      <ErrorText text={teeth.error} />
      <ToothChart marks={marks} selected={tooth} onPick={setTooth} legend="Ногоон: бичлэгтэй шүд. Шүдээ дарж нэмнэ." />
      {tooth !== null && (
        <ToothSheet
          patientId={patientId}
          tooth={tooth}
          records={records.filter((r) => r.tooth === tooth)}
          onClose={() => setTooth(null)}
          onSaved={teeth.reload}
        />
      )}
    </Card>
  );
}

function ToothSheet(props: {
  patientId: string;
  tooth: number;
  records: ToothRecord[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { change, canChange } = useDoctor();
  const [condition, setCondition] = useState('');
  const [surface, setSurface] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    try {
      await change(`/patients/${props.patientId}/teeth`, {
        tooth: props.tooth,
        condition: condition.trim(),
        ...(surface.trim() ? { surface: surface.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      props.onSaved();
      props.onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Sheet title={`${props.tooth}-р шүд`} onClose={props.onClose}>
      <div className="flex flex-col gap-3">
        {props.records.length > 0 && (
          <ul className="flex flex-col gap-1 text-sm" data-testid="tooth-records">
            {props.records.map((r) => (
              <li key={r.id} className="rounded-xl bg-white/10 px-3 py-1.5">
                <span className="font-medium">{r.condition}</span>
                {r.surface && ` · ${r.surface}`} · {date(r.createdAt)}
                {r.note && <span className="block text-white/80">{r.note}</span>}
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          {CONDITIONS.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={condition === c}
              onClick={() => setCondition(c)}
              className={`rounded-full px-3 py-1 text-sm ${condition === c ? 'bg-white text-slate-800' : 'bg-white/20'}`}
            >
              {c}
            </button>
          ))}
        </div>
        <input
          className={input}
          placeholder="Төлөв"
          aria-label="Төлөв"
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
        />
        <input
          className={input}
          placeholder="Гадаргуу (жишээ нь: O, MO)"
          aria-label="Гадаргуу"
          maxLength={20}
          value={surface}
          onChange={(e) => setSurface(e.target.value)}
        />
        <textarea
          className={input}
          rows={2}
          placeholder="Тэмдэглэл"
          aria-label="Тэмдэглэл"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <ErrorText text={error} />
        <Button disabled={!canChange || !condition.trim()} onClick={() => void save()}>
          Нэмэх
        </Button>
      </div>
    </Sheet>
  );
}
