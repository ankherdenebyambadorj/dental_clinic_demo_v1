import { useEffect, useState } from 'react';
import { fetchSlots } from './bookingApi';
import { ANY_DOCTOR, type BookingOptions, type Draft, type Slot } from './flow';
import { clinicToday, formatDate, formatMoney, upcomingDates, weekdayName } from './format';
import { Alert, Choice, Question } from './BookingUi';

export function BranchStep(props: { options: BookingOptions; draft: Draft; onPick: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <Question>Аль салбарт очих вэ?</Question>
      {props.options.branches.map((b) => (
        <Choice key={b.id} selected={props.draft.branchId === b.id} onClick={() => props.onPick(b.id)}>
          <span className="flex flex-col">
            <span className="font-medium">{b.name}</span>
            {b.address && <span className="text-sm text-white/80">{b.address}</span>}
          </span>
        </Choice>
      ))}
    </div>
  );
}

export function ServiceStep(props: { options: BookingOptions; draft: Draft; onPick: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <Question>Ямар үйлчилгээ авах вэ?</Question>
      {props.options.services.map((s) => (
        <Choice key={s.id} selected={props.draft.serviceId === s.id} onClick={() => props.onPick(s.id)}>
          <span className="flex flex-1 flex-col">
            <span className="font-medium">{s.name}</span>
            <span className="text-sm text-white/80">{s.minutes} минут</span>
          </span>
          <span className="text-sm font-medium">{s.price > 0 ? formatMoney(s.price) : 'Үнэгүй'}</span>
        </Choice>
      ))}
    </div>
  );
}

function DoctorPhoto({ name, url }: { name: string; url: string | null }) {
  if (url) return <img src={url} alt="" className="h-12 w-12 shrink-0 rounded-full bg-white/60 object-cover" />;
  return (
    <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/25 text-lg">
      {name.trim().charAt(0) || '🦷'}
    </span>
  );
}

export function DoctorStep(props: { options: BookingOptions; draft: Draft; onPick: (id: string) => void }) {
  const doctors = props.options.doctors.filter((d) => d.branchId === props.draft.branchId);
  return (
    <div className="flex flex-col gap-3">
      <Question>Аль эмчид үзүүлэх вэ?</Question>
      <Choice selected={props.draft.doctorId === ANY_DOCTOR} onClick={() => props.onPick(ANY_DOCTOR)}>
        <span
          aria-hidden
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/25 text-xl"
        >
          🦷
        </span>
        <span className="font-medium">Аль ч эмч</span>
      </Choice>
      {doctors.map((d) => (
        <Choice key={d.id} selected={props.draft.doctorId === d.id} onClick={() => props.onPick(d.id)}>
          <DoctorPhoto name={d.fullName} url={d.photoUrl} />
          <span className="font-medium">{d.fullName}</span>
        </Choice>
      ))}
    </div>
  );
}

export function DateStep(props: { options: BookingOptions; draft: Draft; onPick: (date: string) => void }) {
  const branch = props.options.branches.find((b) => b.id === props.draft.branchId);
  const dates = branch ? upcomingDates(clinicToday(new Date()), branch.hours) : [];
  return (
    <div className="flex flex-col gap-3">
      <Question>Аль өдөр ирэх вэ?</Question>
      <div className="grid grid-cols-2 gap-2">
        {dates.map((date) => (
          <Choice key={date} selected={props.draft.date === date} onClick={() => props.onPick(date)}>
            <span className="flex flex-col">
              <span className="font-medium">{formatDate(date)}</span>
              <span className="text-sm text-white/80">{weekdayName(date)}</span>
            </span>
          </Choice>
        ))}
      </div>
    </div>
  );
}

/** Shows only the free times the server returns for this day. */
export function TimeStep(props: { draft: Draft; notice: string | null; onPick: (slot: Slot) => void }) {
  const { draft } = props;
  const [state, setState] = useState<{ key: string; slots: Slot[] | null; error: string | null }>({
    key: '',
    slots: null,
    error: null,
  });
  const key = [draft.branchId, draft.serviceId, draft.doctorId, draft.date].join('|');
  useEffect(() => {
    let alive = true;
    fetchSlots(draft)
      .then((slots) => alive && setState({ key, slots, error: null }))
      .catch((e: unknown) => alive && setState({ key, slots: [], error: e instanceof Error ? e.message : null }));
    return () => {
      alive = false;
    };
    // The key holds every input of the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const loading = state.key !== key;
  return (
    <div className="flex flex-col gap-3">
      <Question>Хэдэн цагт ирэх вэ?</Question>
      {props.notice && <Alert>{props.notice}</Alert>}
      {loading && <p role="status">Сул цагийг ачаалж байна…</p>}
      {!loading && state.error && <Alert>{state.error}</Alert>}
      {!loading && !state.error && state.slots?.length === 0 && (
        <p role="status">Энэ өдөр сул цаг алга. Өөр өдөр сонгоно уу.</p>
      )}
      {!loading && (
        <div className="grid grid-cols-3 gap-2">
          {state.slots?.map((s) => (
            <Choice key={s.startsAt} selected={draft.slot?.startsAt === s.startsAt} onClick={() => props.onPick(s)}>
              <span className="w-full text-center font-medium">{s.time}</span>
            </Choice>
          ))}
        </div>
      )}
    </div>
  );
}
