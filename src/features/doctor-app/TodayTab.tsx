import { Play } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '../../lib/api';
import { isoDay, time } from '../../lib/format';
import { Button, Card, Empty, ErrorText } from '../mobile/ui';
import { AllergyNote } from './AllergyNote';
import { AppointmentRow } from './AppointmentRow';
import { useDoctor } from './context';
import { nextPatient, STATUS_LABELS } from './schedule';
import type { DoctorAppointment } from './types';
import { VisitSheet } from './VisitSheet';
import { StatusPill } from '../shell/StatusPill';
import { PatientSummaryView, type PatientSummary } from '../patients/summary';
import { TransferButton } from './TransferButton';
import { useLive } from './useLive';
import { Announcements } from '../team-desk/Announcements';
import { Clock } from '../team-desk/Clock';
import { NotesInbox } from '../team-desk/NotesInbox';
import { useDoctorClient } from './teamClient';

/** Өнөөдөр: the next patient with the allergy warning, start and notes (reception finishes), then today's list. */
export function TodayTab() {
  const { data, openPatient } = useDoctor();
  const client = useDoctorClient();
  const [visitId, setVisitId] = useState<string | null>(null);
  const today = data.days.find((d) => d.date === isoDay());
  const appointments = today?.appointments ?? [];
  const next = nextPatient(appointments, new Date());

  const open = (a: DoctorAppointment) => (a.visitId ? setVisitId(a.visitId) : openPatient(a.patientId));
  return (
    <>
      {next ? (
        <NextPatient appointment={next} onVisit={setVisitId} />
      ) : (
        <Card>
          <Empty text="Өнөөдөр хүлээж буй өвчтөн алга." />
        </Card>
      )}
      <Card>
        <h2 className="mb-3 font-extrabold">
          Өнөөдрийн жагсаалт {today?.hours ? `· ${today.hours[0]}–${today.hours[1]}` : ''}
        </h2>
        {appointments.length === 0 ? (
          <Empty text="Өнөөдөр цаг алга." />
        ) : (
          <ul className="flex flex-col gap-2" data-testid="today-list">
            {appointments.map((a) => (
              <AppointmentRow key={a.id} appointment={a} onOpen={() => open(a)} />
            ))}
          </ul>
        )}
      </Card>
      <Card testId="doctor-clock">
        <Clock client={client} />
      </Card>
      <Card testId="doctor-announcements">
        <h2 className="mb-3 font-extrabold">Мэдэгдэл</h2>
        <Announcements client={client} isAdmin={false} />
      </Card>
      <Card testId="doctor-inbox">
        <h2 className="mb-3 font-extrabold">Надад ирсэн тэмдэглэл</h2>
        <NotesInbox client={client} onOpenPatient={openPatient} />
      </Card>
      {visitId && <VisitSheet visitId={visitId} onClose={() => setVisitId(null)} />}
    </>
  );
}

function NextPatient({ appointment: a, onVisit }: { appointment: DoctorAppointment; onVisit: (id: string) => void }) {
  const { change, canChange, reload, openPatient } = useDoctor();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const summary = useLive<PatientSummary>(`/patients/${a.patientId}/summary`);

  const start = async () => {
    setError(null);
    setBusy(true);
    try {
      const { visit } = await change<{ visit: { id: string } }>('/visits', { appointmentId: a.id });
      await reload();
      onVisit(visit.id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const inVisit = a.visitId && a.visitStatus === 'in_progress';
  return (
    <Card testId="next-patient">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm text-ink-2">Дараагийн өвчтөн</h2>
        <StatusPill status={a.status} labels={STATUS_LABELS} />
      </div>
      <p className="text-2xl font-extrabold">{a.patientName}</p>
      <p className="mb-3 text-ink-2">
        {time(a.startsAt)}–{time(a.endsAt)} · {a.serviceName} · {a.roomName}
      </p>
      <div className="flex flex-col gap-2">
        <AllergyNote allergy={a.allergy} />
        {summary.data && <PatientSummaryView summary={summary.data} />}
        <ErrorText text={error} />
        {inVisit && a.visitId ? (
          <Button disabled={!canChange} onClick={() => onVisit(a.visitId as string)}>
            Тэмдэглэл бичих
          </Button>
        ) : (
          <>
            <Button disabled={!canChange || busy || a.status !== 'arrived'} onClick={() => void start()}>
              <Play aria-hidden className="h-4 w-4" />
              Үзлэг эхлүүлэх
            </Button>
            {a.status !== 'arrived' && (
              <p className="text-center text-xs text-ink-2">Ресепшн "Ирсэн" гэж тэмдэглэсний дараа эхэлнэ.</p>
            )}
          </>
        )}
        <Button variant="ghost" onClick={() => openPatient(a.patientId)}>
          Өвчтөний карт
        </Button>
        {!a.visitId && new Date(a.startsAt) > new Date() && <TransferButton appointment={a} />}
      </div>
    </Card>
  );
}
