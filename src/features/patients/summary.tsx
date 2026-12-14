import { date, dateTime, money } from '../../lib/format';

/** GET /patients/:id/summary: what the next doctor needs before the patient sits down. */
export interface PatientSummary {
  lastVisit: { finishedAt: string; note: string; doctorName: string } | null;
  nextStep: { planTitle: string; note: string; serviceName: string | null; tooth: number | null; price: number } | null;
  nextDoctorNote: { text: string; byName: string; at: string | null } | null;
}

/** Last visit note, next plan step and the note for the next doctor, in a few short lines. */
export function PatientSummaryView({ summary }: { summary: PatientSummary }) {
  const { lastVisit, nextStep, nextDoctorNote } = summary;
  const step = nextStep && [nextStep.serviceName, nextStep.note].filter(Boolean).join(' · ');
  return (
    <dl className="flex flex-col gap-2 text-sm" data-testid="patient-summary">
      {nextDoctorNote && (
        <div className="rounded-2xl bg-warn-bg px-3 py-2 text-warn-fg" data-testid="next-doctor-note">
          <dt className="font-bold">Дараагийн эмчид</dt>
          <dd className="whitespace-pre-line">{nextDoctorNote.text}</dd>
          <dd className="text-xs opacity-80">
            {nextDoctorNote.byName}
            {nextDoctorNote.at ? ` · ${dateTime(nextDoctorNote.at)}` : ''}
          </dd>
        </div>
      )}
      <div className="rounded-2xl bg-white/40 px-3 py-2">
        <dt className="font-bold">Сүүлийн үзлэг</dt>
        {lastVisit ? (
          <>
            <dd className="text-xs text-ink-2">
              {date(lastVisit.finishedAt)} · {lastVisit.doctorName}
            </dd>
            <dd className="whitespace-pre-line">{lastVisit.note.trim() || 'Тэмдэглэл бичээгүй.'}</dd>
          </>
        ) : (
          <dd className="text-ink-2">Анх удаа ирж байна.</dd>
        )}
      </div>
      <div className="rounded-2xl bg-white/40 px-3 py-2">
        <dt className="font-bold">Дараагийн алхам</dt>
        {nextStep ? (
          <dd>
            {nextStep.tooth !== null && <b>{nextStep.tooth}-р шүд · </b>}
            {step || nextStep.planTitle}
            <span className="block text-xs text-ink-2">
              {nextStep.planTitle} · ойролцоогоор {money(nextStep.price)}
            </span>
          </dd>
        ) : (
          <dd className="text-ink-2">Төлөвлөсөн алхам алга.</dd>
        )}
      </div>
    </dl>
  );
}
