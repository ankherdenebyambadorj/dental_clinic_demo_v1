import type { Clinic } from '../clinic/useClinic';
import { CtaBanner, ContactStrip } from './ContactPage';
import { BookingPreview, StepsStrip } from './HomeBooking';
import { Hero } from './HomeHero';
import { useT } from './i18n';
import { Icon, IconBox, type IconName } from './Icons';
import { DoctorCard, ServiceCard } from './SiteCards';
import { Eyebrow, Loading } from './SiteFrame';
import type { SiteData } from './useSiteData';
import { useDoctorNearest } from './useSiteMedia';

const WHY: { icon: IconName; title: string; text: string }[] = [
  { icon: 'shield', title: 'Ариутгалын стандарт', text: 'Багаж бүрийг ариутгана' },
  { icon: 'sparkle', title: 'Шинэ тоног төхөөрөмж', text: 'Хурдан, өвдөлт багатай' },
  { icon: 'list', title: 'Ил тод үнэ', text: 'Үнийг урьдчилан харна' },
  { icon: 'heart', title: 'Хүүхдэд ээлтэй', text: 'Тайван, найрсаг орчин' },
];

/** Website home: design pages 1–5 (tablet 16–19, phone 30–34). */
export function HomePage({ clinic, data }: { clinic: Clinic; data: SiteData }) {
  const o = data.options;
  const nearest = useDoctorNearest();
  const t = useT();
  return (
    <>
      <Hero clinic={clinic} options={o} nearest={nearest} />

      <section className="s-wrap s-sec">
        <div className="s-between">
          <div>
            <Eyebrow>{t('Үйлчилгээ')}</Eyebrow>
            <h2 className="s-h2">{t('Түгээмэл үйлчилгээ')}</h2>
            <p className="s-lead">{t('Үнэ, үргэлжлэх хугацааг урьдчилан хараад шууд цаг аваарай.')}</p>
          </div>
          <a href="/services" className="s-link">
            {t('Бүгдийг үзэх')} <Icon name="right" size={18} />
          </a>
        </div>
        {!o && <Loading error={data.error} />}
        <div className="s-grid s-g4" style={{ marginTop: 28 }}>
          {o?.services.slice(0, 4).map((s, i) => (
            <ServiceCard key={s.id} service={s} index={i} />
          ))}
        </div>
        <StepsStrip />
      </section>

      <BookingPreview options={o} />

      {o && o.doctors.length > 0 && (
        <section className="s-wrap s-sec">
          <div className="s-between">
            <div>
              <Eyebrow>{t('Эмч нар')}</Eyebrow>
              <h2 className="s-h2">{t('Манай эмч нар')}</h2>
              <p className="s-lead">{t('Эмчээ өөрөө сонгоод, тухайн эмчийн сул цагаас захиална.')}</p>
            </div>
            <a href="/dentists" className="s-btn2 s-btn-sm">
              {t('Бүх эмчийг үзэх')} <Icon name="right" size={16} />
            </a>
          </div>
          <div className="s-grid s-g4" style={{ marginTop: 28 }}>
            {o.doctors.slice(0, 4).map((d) => (
              <DoctorCard key={d.id} doctor={d} options={o} nearest={nearest.get(d.id)} />
            ))}
          </div>
          <h3 className="s-h3" style={{ marginTop: 40 }}>
            {t('Яагаад биднийг сонгох вэ?')}
          </h3>
          <div className="s-card s-why" style={{ marginTop: 14 }}>
            {WHY.map((w) => (
              <div key={w.title} className="s-row">
                <IconBox name={w.icon} />
                <div>
                  <div className="s-b s-small">{t(w.title)}</div>
                  <div className="s-tiny s-mu">{t(w.text)}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <CtaBanner phone={clinic.phone} />
      <ContactStrip clinic={clinic} />
    </>
  );
}
