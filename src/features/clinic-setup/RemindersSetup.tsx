import { useState } from 'react';
import { useApi } from '../../lib/useApi';
import { Button, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { isoDay, money } from '../../lib/format';
import { smsPreview } from './smsPreview';

export type ReminderSettings = {
  smsEnabled: boolean;
  smsTemplate: string;
  smsSendTime: string;
  smsPrice: number;
  pushEnabled: boolean;
  pushLeadMinutes: number;
  clinicName: string;
  clinicPhone: string | null;
};
type Summary = { month: string; count: number; segments: number; cost: number };

const thisMonth = () => isoDay().slice(0, 7);

/** SMS template, send time and price with the month's count and cost; push lead time. */
export function RemindersSetup(props: {
  settings: ReminderSettings;
  save: (patch: Partial<ReminderSettings>) => Promise<boolean>;
}) {
  const s = props.settings;
  const { token } = useStaff();
  const [template, setTemplate] = useState(s.smsTemplate);
  const [sendTime, setSendTime] = useState(s.smsSendTime);
  const [price, setPrice] = useState(String(s.smsPrice));
  const [lead, setLead] = useState(String(s.pushLeadMinutes));
  const [month, setMonth] = useState(thisMonth);
  const summary = useApi<Summary>(`/sms-log/summary?month=${month}`, token);
  const preview = smsPreview(template, s.clinicName, s.clinicPhone ?? '');

  return (
    <div className="flex flex-col gap-4 border-t border-white/60 pt-4" data-testid="reminders-setup">
      {s.smsEnabled && (
        <>
          <Field label="SMS-ийн загвар" hint="Орлуулагч: {нэр} {огноо} {цаг} {эмнэлэг} {утас}">
            <textarea
              rows={3}
              maxLength={300}
              aria-label="SMS-ийн загвар"
              className="field w-full"
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
            />
          </Field>
          <div className="glass-item rounded-2xl p-3 text-sm" data-testid="sms-preview">
            <p className="muted text-xs">Жишээ ({preview.segments} SMS хэсэг)</p>
            <p>{preview.text}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Илгээх цаг (өмнөх өдөр)">
              <TextInput type="time" value={sendTime} onChange={setSendTime} ariaLabel="Илгээх цаг" />
            </Field>
            <Field label="Нэг SMS хэсгийн үнэ (₮)">
              <TextInput
                inputMode="numeric"
                value={price}
                onChange={(v) => setPrice(v.replace(/\D/g, ''))}
                ariaLabel="Нэг SMS хэсгийн үнэ"
              />
            </Field>
          </div>
        </>
      )}
      {s.pushEnabled && (
        <Field label="Аппын мэдэгдэл: цаг эхлэхээс хэдэн минутын өмнө" hint="15-1440 минут">
          <TextInput
            inputMode="numeric"
            value={lead}
            onChange={(v) => setLead(v.replace(/\D/g, ''))}
            ariaLabel="Мэдэгдлийн хугацаа (минут)"
          />
        </Field>
      )}
      <div>
        <Button
          onClick={() =>
            void props.save({
              ...(s.smsEnabled ? { smsTemplate: template, smsSendTime: sendTime, smsPrice: Number(price || 0) } : {}),
              ...(s.pushEnabled ? { pushLeadMinutes: Number(lead || 0) } : {}),
            })
          }
        >
          Сануулгын тохиргоо хадгалах
        </Button>
      </div>
      {s.smsEnabled && (
        <div className="flex flex-wrap items-end gap-3" data-testid="sms-summary">
          <Field label="SMS-ийн зардал, сар">
            <TextInput type="month" value={month} onChange={(v) => v && setMonth(v)} ariaLabel="SMS-ийн сар" />
          </Field>
          {summary.data && (
            <p className="pb-3 text-sm">
              {summary.data.count} SMS · {summary.data.segments} хэсэг · <b>{money(summary.data.cost)}</b>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
