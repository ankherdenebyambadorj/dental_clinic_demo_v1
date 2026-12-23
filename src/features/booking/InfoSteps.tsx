import { useState, type FormEvent } from 'react';
import { api } from '../../lib/api';
import { Icon } from '../site/Icons';
import { Alert } from './BookingUi';
import { ANY_DOCTOR, type BookingOptions, type Draft, type Slot } from './flow';
import { formatDate, formatMoney, validateName, validatePhone, weekdayName } from './format';

/** Step 5: name and phone. There is no SMS code in public booking, so none is asked. */
export function InfoForm(props: { draft: Draft; onDone: (fullName: string, phone: string) => void }) {
  const [name, setName] = useState(props.draft.fullName);
  const [phone, setPhone] = useState(props.draft.phone);
  const [tried, setTried] = useState(false);
  const nameError = tried ? validateName(name) : null;
  const phoneError = tried ? validatePhone(phone) : null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (validateName(name) === null && validatePhone(phone) === null) props.onDone(name.trim(), phone.trim());
  };
  return (
    <form onSubmit={submit} noValidate id="info-form" style={{ display: 'grid', gap: 14 }}>
      <label className="s-label">
        Нэр
        <input
          className="s-field"
          value={name}
          autoComplete="name"
          maxLength={120}
          placeholder="Таны нэр"
          aria-invalid={nameError !== null}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {nameError && <Alert>{nameError}</Alert>}
      <label className="s-label">
        Утасны дугаар
        <span className="s-phone-field">
          <span aria-hidden>+976</span>
          <input
            className="s-field"
            value={phone}
            inputMode="numeric"
            autoComplete="tel"
            maxLength={8}
            placeholder="0000 0000"
            aria-invalid={phoneError !== null}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
          />
        </span>
      </label>
      {phoneError && <Alert>{phoneError}</Alert>}
      <p className="s-row s-tiny s-mu" style={{ gap: 8 }}>
        <Icon name="shield" size={16} />
        Таны дугаарыг зөвхөн цаг сануулахад ашиглана.
      </p>
      <button type="submit" className="s-btn s-btn-block">
        Үргэлжлүүлэх <Icon name="right" size={18} />
      </button>
    </form>
  );
}

export function doctorName(d: Draft, o: BookingOptions): string {
  return d.doctorId === ANY_DOCTOR ? 'Аль ч эмч' : (o.doctors.find((x) => x.id === d.doctorId)?.fullName ?? '');
}

/** Step 6: every answer with "Засах", the change rule and the send button. */
export function ConfirmList(props: {
  draft: Draft;
  options: BookingOptions;
  onEdit: (designStep: number) => void;
  sending: boolean;
  error: string | null;
  onSend: () => void;
}) {
  const { draft, options } = props;
  const service = options.services.find((s) => s.id === draft.serviceId);
  const branch = options.branches.find((b) => b.id === draft.branchId);
  const rows: { label: string; value: string; edit: number | null }[] = [
    { label: 'Үйлчилгээ', value: service?.name ?? '', edit: 0 },
    ...(options.branches.length > 1 ? [{ label: 'Салбар', value: branch?.name ?? '', edit: 0 }] : []),
    { label: 'Эмч', value: doctorName(draft, options), edit: 1 },
    {
      label: 'Өдөр, цаг',
      value:
        draft.date && draft.slot ? `${formatDate(draft.date)}, ${weekdayName(draft.date)} · ${draft.slot.time}` : '',
      edit: 2,
    },
    { label: 'Хугацаа', value: service ? `${service.minutes} мин` : '', edit: null },
    {
      label: 'Үнэ',
      value: service ? (service.price > 0 ? `${formatMoney(service.price)}-өөс` : 'Үнэгүй') : '',
      edit: null,
    },
    { label: 'Таны мэдээлэл', value: `${draft.fullName} · ${draft.phone}`, edit: 4 },
  ];
  return (
    <>
      <dl className="s-rows" style={{ margin: 0 }}>
        {rows.map((r) => (
          <div key={r.label} style={{ alignItems: 'center' }}>
            <dt className="s-small s-mu" style={{ width: 120, flex: 'none' }}>
              {r.label}
            </dt>
            <dd className="s-b s-small" style={{ flex: 1, margin: 0 }}>
              {r.value}
            </dd>
            {r.edit !== null ? (
              <button type="button" className="s-link s-tiny" onClick={() => props.onEdit(r.edit ?? 0)}>
                Засах
              </button>
            ) : (
              <span style={{ width: 36 }} />
            )}
          </div>
        ))}
      </dl>
      <p className="s-soft s-row s-small" style={{ padding: 14, gap: 10 }}>
        <Icon name="info" size={18} />
        Сул цаг сонгосон тул захиалга шууд баталгаажна. Солих, цуцлах бол 24 цагийн өмнө залгана.
      </p>
      {props.error && <Alert>{props.error}</Alert>}
      <button type="button" className="s-btn s-btn-block" onClick={props.onSend} disabled={props.sending}>
        {props.sending ? 'Илгээж байна…' : 'Цаг баталгаажуулах'}
      </button>
    </>
  );
}

type Nearest = Slot & { date: string };

/** "Хамгийн ойрын сул цаг": skips picking a day and a time when any early time will do. */
export function NearestSlotButton({ draft, onFound }: { draft: Draft; onFound: (date: string, slot: Slot) => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const find = async () => {
    setBusy(true);
    setNote(null);
    try {
      const params = new URLSearchParams({ branchId: draft.branchId ?? '', serviceId: draft.serviceId ?? '' });
      if (draft.doctorId && draft.doctorId !== ANY_DOCTOR) params.set('doctorId', draft.doctorId);
      const { slot } = await api<{ slot: Nearest | null }>(`/public/nearest-slot?${params}`);
      if (slot) onFound(slot.date, { startsAt: slot.startsAt, time: slot.time });
      else setNote('Ойрын 2 долоо хоногт сул цаг алга. Өдрөө сонгоно уу, эсвэл ресепшнд залгана уу.');
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Сүлжээний алдаа гарлаа. Дахин оролдоно уу.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className="s-btn2 s-btn-block" onClick={() => void find()} disabled={busy}>
        <Icon name="clock" size={18} />
        {busy ? 'Хайж байна…' : 'Хамгийн ойрын сул цаг'}
      </button>
      {note && <Alert>{note}</Alert>}
    </>
  );
}
