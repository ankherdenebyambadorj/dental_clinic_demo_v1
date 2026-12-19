import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { dateTime, time } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { usePrefs } from '../shell/prefs';
import { useToast } from '../shell/toast';
import { Button, Card, Chip, Empty, ErrorText, Switch } from '../shell/ui';
import { useStaff } from '../staff/context';

type Reminder = {
  id: string;
  startsAt: string;
  status: string;
  patientName: string;
  patientPhone: string;
  cancelReason: string | null;
};
type Reminders = { leadMinutes: number; calls: Reminder[]; inform: Reminder[] };

const LEADS = [5, 10, 15, 30] as const;
const RESULT_TOAST = {
  coming: 'Ирнэ гэж баталгаажууллаа',
  no_answer: 'Утас аваагүй. 5 минутын дараа дахин сануулна',
  cancel: 'Утсаар цуцалсан гэж тэмдэглэлээ',
} as const;

/** Reception only: who to call before their appointment, and who to tell about a clinic change. */
export function CallReminders({ onChanged }: { onChanged: () => void }) {
  const { token, refreshBadges } = useStaff();
  const { prefs, set } = usePrefs();
  const toast = useToast();
  const path = prefs.callReminders ? `/reminders${prefs.leadMinutes ? `?lead=${prefs.leadMinutes}` : ''}` : null;
  const data = useApi<Reminders>(path, token);
  const announced = useRef(new Set<string>());
  const { reload } = data;

  useEffect(() => {
    if (!path) return;
    const timer = setInterval(reload, 30_000);
    return () => clearInterval(timer);
  }, [path, reload]);

  useEffect(() => {
    for (const c of data.data?.calls ?? []) {
      if (announced.current.has(c.id)) continue;
      announced.current.add(c.id);
      const minutes = Math.max(0, Math.round((new Date(c.startsAt).getTime() - Date.now()) / 60_000));
      toast(`${minutes} минутын дараа: ${c.patientName} руу холбогдоорой`);
    }
  }, [data.data, toast]);

  const mark = async (id: string, what: 'snooze' | 'informed' | 'arrive', done: string) => {
    try {
      await api(`/appointments/${id}/${what}`, { token, body: {} });
      toast(done);
      reload();
      onChanged();
      refreshBadges();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const result = async (c: Reminder, value: 'coming' | 'no_answer' | 'cancel') => {
    setConfirmCancel(null);
    try {
      await api(`/appointments/${c.id}/call-result`, { token, body: { result: value } });
      toast(RESULT_TOAST[value]);
      reload();
      onChanged();
      refreshBadges();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const lead = prefs.leadMinutes ?? data.data?.leadMinutes ?? 10;
  return (
    <Card title="Залгах сануулга" testId="call-reminders">
      <Switch label="Сануулга асаах" checked={prefs.callReminders} onChange={(v) => set({ callReminders: v })} />
      <div className="mt-3 text-sm">
        <span className="mb-1.5 block">Хэдэн минутын өмнө:</span>
        {/* One even row of four, whatever the card width. */}
        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Хэдэн минутын өмнө" data-testid="call-leads">
          {LEADS.map((m) => (
            <Chip
              key={m}
              className="px-0"
              ariaLabel={`${m} мин`}
              active={lead === m}
              disabled={!prefs.callReminders}
              onClick={() => set({ leadMinutes: m })}
            >
              {/* Number over unit, so four fit side by side even in the narrow reception column. */}
              <span className="flex flex-col items-center leading-tight">
                <span>{m}</span>
                <span className="text-[10px] opacity-75">мин</span>
              </span>
            </Chip>
          ))}
        </div>
      </div>
      {prefs.callReminders && (
        <div className="mt-4 flex flex-col gap-3">
          <ErrorText>{data.error}</ErrorText>
          {data.data && data.data.calls.length === 0 && <Empty>Одоогоор залгах хүн алга.</Empty>}
          {data.data?.calls.map((c) => (
            <div key={c.id} className="rounded-2xl bg-white/40 p-3" data-testid="call-item">
              <div className="font-bold">
                {time(c.startsAt)} · {c.patientName}
              </div>
              <a className="text-sm underline" href={`tel:${c.patientPhone}`}>
                {c.patientPhone}
              </a>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => void result(c, 'coming')}>
                  Ирнэ
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void result(c, 'no_answer')}>
                  Утас аваагүй
                </Button>
                {confirmCancel === c.id ? (
                  <Button size="sm" variant="danger" onClick={() => void result(c, 'cancel')}>
                    Тийм, цуцлах
                  </Button>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(c.id)}>
                    Цуцална
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => void mark(c.id, 'arrive', `${c.patientName} ирлээ`)}>
                  Ирсэн
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void mark(c.id, 'snooze', '5 минутын дараа дахин сануулна')}
                >
                  5 мин дараа
                </Button>
              </div>
            </div>
          ))}
          {(data.data?.inform.length ?? 0) > 0 && <h3 className="mt-2 font-extrabold">Мэдэгдэх дуудлага</h3>}
          {data.data?.inform.map((c) => (
            <div key={c.id} className="rounded-[18px] bg-warn-bg p-3 text-warn-fg" data-testid="inform-item">
              <div className="font-bold">{c.patientName}</div>
              <div className="text-sm">
                {dateTime(c.startsAt)} ·{' '}
                {c.status === 'cancelled' ? `Цуцлагдсан: ${c.cancelReason ?? ''}` : 'Цаг өөрчлөгдсөн'}
              </div>
              <a className="text-sm underline" href={`tel:${c.patientPhone}`}>
                {c.patientPhone}
              </a>
              <div className="mt-2">
                <Button size="sm" onClick={() => void mark(c.id, 'informed', 'Мэдэгдсэн гэж тэмдэглэлээ')}>
                  Мэдэгдсэн
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
