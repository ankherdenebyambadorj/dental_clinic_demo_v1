import { useEffect, useState } from 'react';
import { weekdayShort } from '../../lib/format';
import { fetchSlots } from '../booking/bookingApi';
import type { Slot } from '../booking/flow';
import { clinicToday, upcomingDates, type Hours } from '../booking/format';
import { useT } from './i18n';

/** The next open days of a branch (clinic time). */
export function openDays(hours: Hours, count: number): string[] {
  return upcomingDates(clinicToday(new Date()), hours, count);
}

/** Free times for one doctor, service and day, from the same public endpoint /book uses. */
export function useFreeSlots(pick: { branchId: string; serviceId: string; doctorId: string; date: string } | null) {
  const key = pick ? `${pick.branchId}|${pick.serviceId}|${pick.doctorId}|${pick.date}` : '';
  const [state, setState] = useState<{ key: string; slots: Slot[]; error: string | null } | null>(null);
  useEffect(() => {
    if (!pick) return;
    let alive = true;
    fetchSlots({
      branchId: pick.branchId,
      serviceId: pick.serviceId,
      doctorId: pick.doctorId,
      date: pick.date,
      slot: null,
      fullName: '',
      phone: '',
    })
      .then((slots) => alive && setState({ key, slots, error: null }))
      .catch((e: unknown) => alive && setState({ key, slots: [], error: e instanceof Error ? e.message : null }));
    return () => {
      alive = false;
    };
    // `key` stands for the four ids; the object itself is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // An answer for other picks is not shown: the list is "loading" until this pick's answer comes.
  return state && state.key === key ? { slots: state.slots, error: state.error } : { slots: null, error: null };
}

/** "Өдөр сонгох": weekday and day number buttons. */
export function DayButtons(props: { days: string[]; value: string; onPick: (day: string) => void }) {
  const t = useT();
  return (
    <div className="s-days" role="group" aria-label={t('Өдөр сонгох')}>
      {props.days.map((d) => (
        <button
          key={d}
          type="button"
          className="s-day"
          aria-pressed={d === props.value}
          onClick={() => props.onPick(d)}
          data-testid="slot-day"
        >
          <span>{weekdayShort(d)}</span>
          <b>{Number(d.slice(8))}</b>
        </button>
      ))}
    </div>
  );
}

/** "Цаг сонгох": the free times only. */
export function TimeButtons(props: {
  slots: Slot[] | null;
  error: string | null;
  value: string | null;
  onPick: (slot: Slot) => void;
  max?: number;
  soft?: boolean;
}) {
  const t = useT();
  if (props.slots === null) return <p className="s-small s-mu">{t('Сул цаг хайж байна…')}</p>;
  if (props.slots.length === 0)
    return <p className="s-small s-mu">{props.error ?? t('Энэ өдөр сул цаг алга. Өөр өдөр сонгоно уу.')}</p>;
  return (
    <div className="s-times" role="group" aria-label={t('Цаг сонгох')}>
      {props.slots.slice(0, props.max ?? 12).map((s) => (
        <button
          key={s.startsAt}
          type="button"
          className={props.soft && s.startsAt !== props.value ? 's-time s-time-soft' : 's-time'}
          aria-pressed={s.startsAt === props.value}
          onClick={() => props.onPick(s)}
          data-testid="slot-time"
        >
          {s.time}
        </button>
      ))}
    </div>
  );
}

type Base = { branchId: string; serviceId: string; doctorId: string };

function DayColumn(props: {
  base: Base;
  day: string;
  value: string | null;
  onPick: (day: string, slot: Slot) => void;
}) {
  const t = useT();
  const free = useFreeSlots({ ...props.base, date: props.day });
  return (
    <div className="s-week-col" data-testid="slot-day">
      <div className="s-day" aria-pressed={free.slots?.some((s) => s.startsAt === props.value) ?? false}>
        <span>{weekdayShort(props.day)}</span>
        <b>{Number(props.day.slice(8))}</b>
      </div>
      {free.slots === null && <span className="s-tiny s-mu">…</span>}
      {free.slots?.length === 0 && <span className="s-time s-time-none">{t('Сул цаггүй')}</span>}
      {free.slots?.slice(0, 4).map((s) => (
        <button
          key={s.startsAt}
          type="button"
          className={s.startsAt === props.value ? 's-time' : 's-time s-time-soft'}
          aria-pressed={s.startsAt === props.value}
          aria-label={`${weekdayShort(props.day)} ${Number(props.day.slice(8))}, ${s.time}`}
          onClick={() => props.onPick(props.day, s)}
          data-testid="slot-time"
        >
          {s.time}
        </button>
      ))}
    </div>
  );
}

/** Design page 7 "Энэ 7 хоногийн сул цаг": one column per open day with its first free times. */
export function WeekColumns(props: {
  base: Base;
  days: string[];
  value: string | null;
  onPick: (day: string, slot: Slot) => void;
}) {
  return (
    <div className="s-week">
      {props.days.map((d) => (
        <DayColumn key={d} base={props.base} day={d} value={props.value} onPick={props.onPick} />
      ))}
    </div>
  );
}
