import { useState } from 'react';
import { dayWithWeekday } from '../../lib/format';
import type { BookingOptions, Slot } from '../booking/flow';
import { bookHref } from '../booking/prefill';
import { useT } from './i18n';
import { Icon } from './Icons';
import { Eyebrow } from './SiteFrame';
import { DayButtons, openDays, TimeButtons, useFreeSlots } from './SlotPicker';

const STEP_NAMES = ['Үйлчилгээ', 'Эмч', 'Өдөр', 'Цаг', 'Нэр, утас', 'Шалгах', 'Баталгаажлаа'];

/** Design page 2: "Нэг дэлгэцэнд нэг асуулт, 6 алхамд дуусна" strip. */
export function StepsStrip({ done = 4 }: { done?: number }) {
  const t = useT();
  return (
    <div className="s-card s-pad" style={{ marginTop: 24 }}>
      <h3 className="s-b">{t('Нэг дэлгэцэнд нэг асуулт, 6 алхамд дуусна')}</h3>
      <p className="s-small s-mu">{t('«Буцах» товчоор өмнөх алхам руугаа хэзээ ч очно.')}</p>
      <ol className="s-steps" aria-label={t('Захиалгын алхам')}>
        {STEP_NAMES.map((name, i) => {
          const last = i === STEP_NAMES.length - 1;
          const cls = last ? 's-step s-end' : i < done ? 's-step s-done' : 's-step';
          return (
            <li key={name} className={cls}>
              <span className="s-step-n">{last ? <Icon name="check" size={18} /> : i + 1}</span>
              <span>{t(name)}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * Design page 3: "Цагаа хэдхэн товшилтоор". A working preview of booking step 4 for the first
 * doctor and service: real free times; "Үргэлжлүүлэх" opens /book with the picks.
 */
export function BookingPreview({ options }: { options: BookingOptions | null }) {
  const t = useT();
  const doctor = options?.doctors.find((d) => d.branchId !== null) ?? null;
  const branch = options?.branches.find((b) => b.id === doctor?.branchId) ?? null;
  const service = options?.services[0] ?? null;
  const days = branch ? openDays(branch.hours, 6) : [];
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const date = day ?? days[0] ?? null;
  const free = useFreeSlots(
    doctor && branch && service && date
      ? { branchId: branch.id, serviceId: service.id, doctorId: doctor.id, date }
      : null,
  );
  const ticks = [
    'Нэг дэлгэцэнд нэг асуулт',
    'Зөвхөн сул цаг харагдана',
    '«Буцах» товчоор өмнөх алхмаа засна',
    'Төлбөргүй, шууд баталгаажна',
  ];
  return (
    <section className="s-wrap s-sec">
      <div className="s-split">
        <div className="s-sticky-col">
          <Eyebrow>{t('Цаг захиалга')}</Eyebrow>
          <h2 className="s-h2">{t('Цагаа хэдхэн товшилтоор')}</h2>
          <p className="s-lead">
            {t('Өвчтөн өөрөө сул цагаа сонгоод захиална. Ресепшн шууд харж, цагаас өмнө сануулна.')}
          </p>
          <ul className="s-ticks">
            {ticks.map((x) => (
              <li key={x}>
                <span className="s-tick">
                  <Icon name="check" size={16} />
                </span>
                {t(x)}
              </li>
            ))}
          </ul>
          {slot && doctor && service && (
            <div className="s-card s-pad s-row" style={{ marginTop: 28, maxWidth: 380 }}>
              <span
                className="s-ico s-ico-lg"
                style={{ background: 'var(--s-ok)', color: '#fff', width: 44, height: 44 }}
              >
                <Icon name="check" />
              </span>
              <div>
                <div className="s-b">{t('Таны сонгосон цаг')}</div>
                <div className="s-small s-mu">
                  {dayWithWeekday(date ?? '')} · {slot.time}
                </div>
                <div className="s-small s-mu">
                  {doctor.fullName} · {service.name}
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="s-card s-pad-lg s-preview" data-testid="booking-preview">
          <div className="s-row">
            <a href={bookHref({})} className="s-back" aria-label={t('Цаг захиалах')}>
              <Icon name="back" size={18} />
            </a>
            <h3 className="s-h3" style={{ flex: 1, textAlign: 'center' }}>
              {t('Цаг захиалах')}
            </h3>
            <span className="s-count">4 / 6</span>
          </div>
          <div className="s-bar" style={{ marginTop: 18 }}>
            <span style={{ width: '66%' }} />
          </div>
          <p className="s-tiny s-b" style={{ marginTop: 12, color: 'var(--s-link)', textTransform: 'uppercase' }}>
            {t('Алхам 4 · Өдөр, цаг сонгох')}
          </p>
          {!doctor || !service ? (
            <p className="s-mu" style={{ marginTop: 16 }}>
              {t('Ачааллаж байна…')}
            </p>
          ) : (
            <>
              <div className="s-option" style={{ marginTop: 14, cursor: 'default' }}>
                <span className="s-avatar">
                  <Icon name="user" size={18} />
                </span>
                <span style={{ minWidth: 0 }}>
                  <span className="s-b" style={{ display: 'block' }}>
                    {doctor.fullName}
                  </span>
                  <span className="s-tiny s-mu">
                    {[doctor.qualifications, service.name].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <a href="/dentists" className="s-link s-small" style={{ marginLeft: 'auto' }}>
                  {t('Солих')}
                </a>
              </div>
              <p className="s-b" style={{ margin: '20px 0 10px' }}>
                {t('Өдөр сонгох')}
              </p>
              <DayButtons
                days={days}
                value={date ?? ''}
                onPick={(d) => {
                  setDay(d);
                  setSlot(null);
                }}
              />
              <p className="s-b" style={{ margin: '20px 0 10px' }}>
                {t('Цаг сонгох')}
              </p>
              <TimeButtons
                slots={free.slots}
                error={free.error}
                value={slot?.startsAt ?? null}
                onPick={setSlot}
                max={8}
              />
              <a
                href={bookHref({ doctor: doctor.id, service: service.id, date: date ?? undefined })}
                className="s-btn s-btn-block"
                style={{ marginTop: 24 }}
              >
                {t('Үргэлжлүүлэх')} <Icon name="right" size={18} />
              </a>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
