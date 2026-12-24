import { useState } from 'react';
import { weekdayShort } from '../../lib/format';
import { IconBox, serviceIcon } from '../site/Icons';
import { nearestText } from '../site/nearest';
import { Portrait } from '../site/SiteCards';
import { useFreeSlots } from '../site/SlotPicker';
import { RadioRow } from './BookingUi';
import { ANY_DOCTOR, type BookingOptions, type Draft, type Slot } from './flow';
import { clinicToday, formatDate, formatMoney, upcomingDates } from './format';

const price = (p: number) => (p > 0 ? `${formatMoney(p)}-өөс` : 'Үнэгүй');

/** Step 1: the branch (when there are several) and the service, with search. */
export function ServiceChoice(props: {
  options: BookingOptions;
  draft: Draft;
  onBranch: (id: string) => void;
  onService: (id: string) => void;
}) {
  const { options, draft } = props;
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const q = query.trim().toLowerCase();
  const found = options.services.filter((s) => !q || s.name.toLowerCase().includes(q));
  const shown = all || q ? found : found.slice(0, 6);
  return (
    <>
      {options.branches.length > 1 && (
        <div className="s-row" role="group" aria-label="Салбар сонгох" style={{ flexWrap: 'wrap', gap: 8 }}>
          {options.branches.map((b) => (
            <button
              key={b.id}
              type="button"
              className="s-chip"
              aria-pressed={draft.branchId === b.id}
              onClick={() => props.onBranch(b.id)}
              title={b.address ?? undefined}
            >
              {b.name}
            </button>
          ))}
        </div>
      )}
      {options.branches.length > 1 && !draft.branchId ? (
        <p className="s-small s-mu">Эхлээд очих салбараа сонгоно уу.</p>
      ) : (
        <>
          <input
            className="s-field"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Үйлчилгээ хайх"
            aria-label="Үйлчилгээ хайх"
          />
          {shown.map((s, i) => (
            <RadioRow key={s.id} selected={draft.serviceId === s.id} onClick={() => props.onService(s.id)}>
              <IconBox name={serviceIcon(s.name, i)} size="sm" />
              <span style={{ minWidth: 0 }}>
                <span className="s-b" style={{ display: 'block' }}>
                  {s.name}
                </span>
                <span className="s-tiny s-mu">
                  {s.minutes} мин · {price(s.price)}
                </span>
              </span>
            </RadioRow>
          ))}
          {found.length === 0 && <p className="s-small s-mu">Хайлтад тохирох үйлчилгээ алга.</p>}
          {!all && !q && found.length > 6 && (
            <button type="button" className="s-link s-small" onClick={() => setAll(true)}>
              Бүгдийг харах ({found.length})
            </button>
          )}
        </>
      )}
    </>
  );
}

/** Step 2: "Аль ч эмч" first, then the branch's doctors with their nearest free time. */
export function DoctorChoice(props: {
  options: BookingOptions;
  draft: Draft;
  nearest: Map<string, string>;
  onPick: (id: string) => void;
}) {
  const doctors = props.options.doctors.filter((d) => d.branchId === props.draft.branchId);
  const times = doctors.map((d) => props.nearest.get(d.id)).filter((x): x is string => !!x);
  const first = times.sort()[0];
  return (
    <>
      <RadioRow selected={props.draft.doctorId === ANY_DOCTOR} onClick={() => props.onPick(ANY_DOCTOR)}>
        <IconBox name="sparkle" size="sm" />
        <span>
          <span className="s-b" style={{ display: 'block' }}>
            Аль ч эмч
          </span>
          {first && <span className="s-tiny s-mu">Хамгийн эрт: {nearestText(first)}</span>}
        </span>
      </RadioRow>
      {doctors.map((d) => {
        const at = props.nearest.get(d.id);
        return (
          <RadioRow key={d.id} selected={props.draft.doctorId === d.id} onClick={() => props.onPick(d.id)}>
            <span style={{ width: 48, height: 48, flex: 'none' }}>
              <Portrait src={d.photoUrl} alt="" fill />
            </span>
            <span style={{ minWidth: 0 }}>
              <span className="s-b" style={{ display: 'block' }}>
                {d.fullName}
              </span>
              <span className="s-tiny s-mu" style={{ display: 'block' }}>
                {[d.qualifications, d.experienceYears ? `${d.experienceYears} жил туршлага` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {at && (
                <span className="s-tiny s-b" style={{ color: 'var(--s-ok-text)' }}>
                  Сул цаг: {nearestText(at)}
                </span>
              )}
            </span>
          </RadioRow>
        );
      })}
    </>
  );
}

/** Step 3: the next 14 open days of the branch. */
export function DateChoice(props: { options: BookingOptions; draft: Draft; onPick: (date: string) => void }) {
  const branch = props.options.branches.find((b) => b.id === props.draft.branchId);
  const dates = branch ? upcomingDates(clinicToday(new Date()), branch.hours) : [];
  return (
    <div className="s-days s-days-all" role="group" aria-label="Өдөр сонгох">
      {dates.map((d) => (
        <button
          key={d}
          type="button"
          className="s-day"
          aria-pressed={props.draft.date === d}
          aria-label={formatDate(d)}
          onClick={() => props.onPick(d)}
        >
          <span>{weekdayShort(d)}</span>
          <b>{Number(d.slice(8))}</b>
          <span className="s-tiny">{d.slice(5, 7)} сар</span>
        </button>
      ))}
    </div>
  );
}

/** Step 4: only the free times the server returns for this day. */
export function TimeChoice(props: { draft: Draft; notice: string | null; onPick: (slot: Slot) => void }) {
  const { draft } = props;
  const free = useFreeSlots(
    draft.branchId && draft.serviceId && draft.doctorId && draft.date
      ? { branchId: draft.branchId, serviceId: draft.serviceId, doctorId: draft.doctorId, date: draft.date }
      : null,
  );
  return (
    <>
      {props.notice && (
        <p role="alert" className="s-alert">
          {props.notice}
        </p>
      )}
      {free.slots === null && (
        <p role="status" className="s-small s-mu">
          Сул цагийг ачаалж байна…
        </p>
      )}
      {free.error && (
        <p role="alert" className="s-alert">
          {free.error}
        </p>
      )}
      {free.slots?.length === 0 && !free.error && (
        <p role="status" className="s-small s-mu">
          Энэ өдөр сул цаг алга. Өөр өдөр сонгоно уу.
        </p>
      )}
      <div className="s-times" role="group" aria-label="Цаг сонгох">
        {free.slots?.map((s) => (
          <button
            key={s.startsAt}
            type="button"
            className="s-time"
            aria-pressed={draft.slot?.startsAt === s.startsAt}
            onClick={() => props.onPick(s)}
          >
            {s.time}
          </button>
        ))}
      </div>
    </>
  );
}
