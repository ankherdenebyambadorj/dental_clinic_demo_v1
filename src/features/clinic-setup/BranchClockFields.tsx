import { useState } from 'react';
import { Button, Field, TextInput } from '../shell/ui';
import { clockErrorText } from '../team-desk/clockSession';
import { readFix } from '../team-desk/geo';

export type ClockDraft = { latitude: string; longitude: string; radiusM: string };

export const clockDraftOf = (b?: {
  clockLatitude: number | null;
  clockLongitude: number | null;
  clockRadiusM: number;
}): ClockDraft => ({
  latitude: b?.clockLatitude?.toString() ?? '',
  longitude: b?.clockLongitude?.toString() ?? '',
  radiusM: String(b?.clockRadiusM ?? 100),
});

/** The request fields; the server checks the ranges and that both coordinates come together. */
export function clockBody(d: ClockDraft) {
  const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));
  return { clockLatitude: num(d.latitude), clockLongitude: num(d.longitude), clockRadiusM: Number(d.radiusM) };
}

/** Attendance point of a branch: staff clock in and out only within the radius. */
export function BranchClockFields({ value, onChange }: { value: ClockDraft; onChange: (d: ClockDraft) => void }) {
  const [note, setNote] = useState<string | null>(null);
  const here = async () => {
    setNote(null);
    try {
      const fix = await readFix();
      onChange({ ...value, latitude: fix.latitude.toFixed(6), longitude: fix.longitude.toFixed(6) });
      setNote(`Одоогийн байршлыг авлаа (нарийвчлал ±${Math.round(fix.accuracy)} м).`);
    } catch (err) {
      setNote(clockErrorText(err));
    }
  };
  return (
    <fieldset className="flex flex-col gap-3 rounded-2xl bg-white/40 p-3" data-testid="branch-clock">
      <legend className="px-1 font-bold">Ирцийн байршил</legend>
      <p className="muted text-xs">
        Ажилтан энэ цэгээс радиус дотор байхдаа л ирж, явсан цагаа бүртгэнэ. Хоосон бол энэ салбарт ирц бүртгэхгүй.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Өргөрөг">
          <TextInput
            value={value.latitude}
            onChange={(latitude) => onChange({ ...value, latitude })}
            inputMode="decimal"
            ariaLabel="Ирцийн өргөрөг"
          />
        </Field>
        <Field label="Уртраг">
          <TextInput
            value={value.longitude}
            onChange={(longitude) => onChange({ ...value, longitude })}
            inputMode="decimal"
            ariaLabel="Ирцийн уртраг"
          />
        </Field>
        <Field label="Радиус (метр)">
          <TextInput
            value={value.radiusM}
            onChange={(v) => onChange({ ...value, radiusM: v.replace(/\D/g, '') })}
            inputMode="numeric"
            maxLength={4}
            ariaLabel="Ирцийн радиус"
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="ghost" onClick={() => void here()}>
          Одоогийн байршлыг авах
        </Button>
        {note && <span className="text-xs">{note}</span>}
      </div>
    </fieldset>
  );
}
