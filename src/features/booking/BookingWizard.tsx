import { useEffect, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { addDays, dayLabel, isoDay, money, weekdayShort } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import type { PatientListItem } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Button, Dialog, Empty, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { TimePicker, type Slot } from './TimePicker';
import { DuplicateWarning, useDuplicateCheck } from '../patients/duplicates';

type Step = 'patient' | 'service' | 'doctor' | 'day' | 'time' | 'confirm';
const STEPS: Step[] = ['patient', 'service', 'doctor', 'day', 'time', 'confirm'];
const QUESTIONS: Record<Step, string> = {
  patient: 'Хэнд захиалах вэ?',
  service: 'Ямар үйлчилгээ вэ?',
  doctor: 'Аль эмч вэ?',
  day: 'Аль өдөр вэ?',
  time: 'Хэдэн цагт вэ?',
  confirm: 'Захиалгаа шалгана уу',
};

export interface WizardStart {
  patient?: { id: string; fullName: string };
  serviceId?: string;
  doctorId?: string;
}

/** "+ Шинэ захиалга": one question per screen. */
export function BookingWizard({
  start,
  onClose,
  onBooked,
}: {
  start: WizardStart;
  onClose: () => void;
  onBooked: () => void;
}) {
  const { token, services, staff, refreshBadges } = useStaff();
  const toast = useToast();
  const [patient, setPatient] = useState(start.patient ?? null);
  const [serviceId, setServiceId] = useState(start.serviceId ?? '');
  const [doctorId, setDoctorId] = useState(start.doctorId ?? '');
  const [day, setDay] = useState('');
  const [slot, setSlot] = useState<Slot | null>(null);
  const [step, setStep] = useState<Step>(start.patient && start.serviceId && start.doctorId ? 'day' : 'patient');
  const [error, setError] = useState<string | null>(null);
  const service = services.find((s) => s.id === serviceId);
  const doctor = staff.find((s) => s.id === doctorId);
  const index = STEPS.indexOf(step);
  const next = () => setStep(STEPS[index + 1]);
  // "Өмнөх шиг": the patient's last doctor and service are offered first.
  const last = useApi<{ last: { doctorId: string; serviceId: string } | null }>(
    patient ? `/patients/${patient.id}/last-booking` : null,
    token,
  ).data?.last;
  const lastService = services.find((s) => s.id === last?.serviceId && s.active);
  const lastDoctor = staff.find((s) => s.id === last?.doctorId && s.role === 'doctor');
  const firstThen = <T extends { id: string }>(list: T[], id: string | undefined) =>
    [...list].sort((a, b) => Number(b.id === id) - Number(a.id === id));

  const book = async () => {
    if (!patient || !slot) return;
    setError(null);
    try {
      await api('/appointments', {
        token,
        body: { patientId: patient.id, serviceId, doctorId, startsAt: slot.startsAt },
      });
      toast(`Захиалга үүслээ: ${patient.fullName}, ${dayLabel(day)} ${slot.time}`);
      refreshBadges();
      onBooked();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const today = isoDay();
  return (
    <Dialog title={`${index + 1}/${STEPS.length}. ${QUESTIONS[step]}`} onClose={onClose} wide={step === 'time'}>
      <div className="flex flex-col gap-3" data-testid={`wizard-${step}`}>
        {step === 'patient' && (
          <PatientStep
            onPick={(p) => {
              setPatient(p);
              next();
            }}
          />
        )}
        {step === 'service' && lastService && lastDoctor && (
          <button
            type="button"
            data-testid="repeat-last"
            onClick={() => {
              setServiceId(lastService.id);
              setDoctorId(lastDoctor.id);
              setStep('day');
            }}
            className="rounded-2xl bg-accent px-4 py-3 text-left text-white"
          >
            <span className="block text-xs opacity-90">Өмнөх шиг</span>
            {lastService.name} · {lastDoctor.fullName || 'Нэргүй эмч'}
          </button>
        )}
        {step === 'service' &&
          firstThen(
            services.filter((s) => s.active),
            lastService?.id,
          ).map((s) => (
            <Choice key={s.id} onClick={() => (setServiceId(s.id), next())} active={s.id === serviceId}>
              {s.name} · {s.minutes} мин · {money(s.price)}
              {s.id === lastService?.id && <span className="ml-2 text-xs">(өмнөх)</span>}
            </Choice>
          ))}
        {step === 'doctor' &&
          firstThen(
            staff.filter((s) => s.role === 'doctor'),
            lastDoctor?.id,
          ).map((d) => (
            <Choice key={d.id} onClick={() => (setDoctorId(d.id), next())} active={d.id === doctorId}>
              {d.fullName || 'Нэргүй эмч'}
              {d.id === lastDoctor?.id && <span className="ml-2 text-xs">(өмнөх эмч)</span>}
            </Choice>
          ))}
        {step === 'day' && (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {Array.from({ length: 21 }, (_, i) => addDays(today, i)).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === day}
                onClick={() => {
                  setDay(d);
                  setSlot(null);
                  next();
                }}
                className={`rounded-xl px-2 py-2 text-sm ${d === day ? 'bg-ink text-white' : 'bg-white/50 hover:bg-white/75'}`}
              >
                <span className="block text-xs">{weekdayShort(d)}</span>
                {d.slice(5).replace('-', '.')}
              </button>
            ))}
          </div>
        )}
        {step === 'time' && (
          <TimePicker
            date={day}
            doctorId={doctorId}
            serviceId={serviceId}
            patientId={patient?.id}
            value={slot?.startsAt ?? null}
            onPick={(s) => {
              setSlot(s);
              next();
            }}
          />
        )}
        {step === 'confirm' && (
          <div className="flex flex-col gap-1 text-sm">
            <p>Үйлчлүүлэгч: {patient?.fullName}</p>
            <p>
              Үйлчилгээ: {service?.name} · {service ? money(service.price) : ''}
            </p>
            <p>Эмч: {doctor?.fullName}</p>
            <p>
              Цаг: {dayLabel(day)} {slot?.time}
            </p>
            <ErrorText>{error}</ErrorText>
            <Button className="mt-3" onClick={() => void book()}>
              Захиалах
            </Button>
          </div>
        )}
        {index > 0 && (
          <Button variant="ghost" onClick={() => setStep(STEPS[index - 1])}>
            Буцах
          </Button>
        )}
      </div>
    </Dialog>
  );
}

function Choice(props: { onClick: () => void; active: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={`rounded-2xl px-4 py-3 text-left ${props.active ? 'bg-ink text-white' : 'bg-white/50 hover:bg-white/75'}`}
    >
      {props.children}
    </button>
  );
}

/** Search by name or phone, or add a new patient (8-digit phone, no duplicates). */
function PatientStep({ onPick }: { onPick: (p: { id: string; fullName: string }) => void }) {
  const { token } = useStaff();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const found = useApi<{ patients: PatientListItem[] }>(
    debounced ? `/patients?q=${encodeURIComponent(debounced)}` : null,
    token,
  );

  const dup = useDuplicateCheck(token);
  const add = async (confirmDuplicate = false) => {
    setError(null);
    if (!/^[0-9]{8}$/.test(phone)) return setError('Утасны дугаар 8 оронтой тоо байна.');
    try {
      if (!confirmDuplicate && (await dup.check(name, phone))) return;
      const res = await api<{ patient: { id: string; fullName: string } }>('/patients', {
        token,
        body: { fullName: name, phone, confirmDuplicate },
      });
      onPick(res.patient);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (adding) {
    return (
      <>
        <Field label="Овог нэр">
          <TextInput value={name} onChange={(v) => (setName(v), dup.clear())} ariaLabel="Овог нэр" />
        </Field>
        <Field label="Утас (8 орон)">
          <TextInput
            value={phone}
            onChange={(v) => (setPhone(v.replace(/\D/g, '')), dup.clear())}
            inputMode="numeric"
            maxLength={8}
            ariaLabel="Утас"
          />
        </Field>
        <ErrorText>{error}</ErrorText>
        {dup.similar.length > 0 ? (
          <DuplicateWarning similar={dup.similar} onPick={onPick} onSaveNew={() => void add(true)} />
        ) : (
          <Button disabled={!name.trim() || phone.length !== 8} onClick={() => void add()}>
            Нэмээд үргэлжлүүлэх
          </Button>
        )}
        <Button variant="ghost" onClick={() => setAdding(false)}>
          Хайлт руу буцах
        </Button>
      </>
    );
  }
  return (
    <>
      <TextInput value={q} onChange={setQ} placeholder="Нэр эсвэл утсаар хайх" ariaLabel="Өвчтөн хайх" />
      {found.data?.patients.map((p) => (
        <Choice key={p.id} active={false} onClick={() => onPick(p)}>
          {p.fullName} · {p.phone}
        </Choice>
      ))}
      {debounced && found.data?.patients.length === 0 && <Empty>Олдсонгүй.</Empty>}
      <Button variant="ghost" onClick={() => setAdding(true)}>
        + Шинэ өвчтөн
      </Button>
    </>
  );
}
