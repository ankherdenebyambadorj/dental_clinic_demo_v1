import type { Clinic } from '../clinic/useClinic';
import { BookSteps, SectionHead, Stat, WhyUs } from './HomeBlocks';
import { Hero, Marquee } from './HomeHero';
import { useT } from './i18n';
import { IconTile, type IconName } from './Icons';
import { DoctorCard, Loading, Photo, ROOM_PHOTOS, ServiceCard } from './SiteCards';
import { cssVars, H2, Section } from './SiteFrame';
import { PromotionsSection, ReviewsSection } from './SiteExtras';
import { AppSection, GalleryGrid } from './SiteMedia';
import type { SiteData } from './useSiteData';
import { useDoctorNearest, useSiteMedia } from './useSiteMedia';

export function HomePage({ clinic, data }: { clinic: Clinic; data: SiteData }) {
  const o = data.options;
  const media = useSiteMedia();
  const nearest = useDoctorNearest();
  const t = useT();
  return (
    <>
      <Hero clinic={clinic} />
      <PromotionsSection />
      {o && o.services.length > 0 && <Marquee items={o.services.map((s) => s.name)} />}
      {o && (
        <Section top={48}>
          <div
            className="gi-glass gi-g gi-pop"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', padding: '44px 12px' }}
          >
            <Stat value={o.branches.length} label={t('Салбар')} first />
            <Stat value={o.doctors.length} label={t('Эмч')} />
            <Stat value={o.services.length} label={t('Үйлчилгээ')} />
          </div>
        </Section>
      )}

      <Section>
        <SectionHead
          title={t('Таны хэрэгтэй бүх эмчилгээ')}
          text={t('Үзлэгээс имплант хүртэл нэг дор, нэг эмнэлэгт.')}
          link={{ href: '/services', label: 'Бүх үйлчилгээ' }}
        />
        {!o && <Loading error={data.error} />}
        <div
          className="gi-g gi-c3t2 gi-rail"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 24 }}
        >
          {o?.services.slice(0, 6).map((s, i) => (
            <ServiceCard key={s.id} service={s} index={i} />
          ))}
        </div>
      </Section>

      <Section>
        <div className="gi-reveal" style={{ maxWidth: 640, marginBottom: 44 }}>
          <H2>{t('Таныг тайван угтах орчин')}</H2>
          <p className="gi-mu" style={{ marginTop: 12 }}>
            {t('Цэвэр, гэрэлтэй, том хүн бүрт мөн хүүхдэд тохирсон тав тухтай орчин.')}
          </p>
        </div>
        <GalleryGrid
          images={media.gallery.slice(0, 6)}
          fallback={
            <div
              className="gi-g gi-ag gi-g12"
              style={{ display: 'grid', gridTemplateColumns: 'repeat(12,minmax(0,1fr))', gridAutoRows: 260, gap: 24 }}
            >
              <Photo {...ROOM_PHOTOS.reception} style={{ gridColumn: 'span 7', gridRow: 'span 2' }} />
              <Photo {...ROOM_PHOTOS.waiting} style={{ gridColumn: 'span 5' }} />
              <Photo {...ROOM_PHOTOS.kids} style={{ gridColumn: 'span 5' }} />
            </div>
          }
        />
      </Section>

      <TreatmentRoom />

      <WhyUs />

      {o && o.doctors.length > 0 && (
        <Section>
          <SectionHead
            title={t('Манай эмч нар')}
            text={t('Мэргэжлийн эмч нар таныг хүлээж байна.')}
            link={{ href: '/dentists', label: 'Бүх эмч нар' }}
          />
          <div
            className="gi-g gi-rail gi-c3"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 24 }}
          >
            {o.doctors.slice(0, 3).map((d, i) => (
              <DoctorCard key={d.id} doctor={d} options={o} index={i} nearest={nearest.get(d.id)} />
            ))}
          </div>
        </Section>
      )}

      <Section>
        <div
          className="gi-g gi-stk gi-g12"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(12,minmax(0,1fr))',
            gap: '40px 24px',
            alignItems: 'center',
          }}
        >
          <div className="gi-l" style={{ gridColumn: 'span 5' }}>
            <H2>{t('Өөрчлөлтийг нэг гүйлгэхэд хар')}</H2>
            <p className="gi-mu" style={{ marginTop: 14, maxWidth: 440 }}>
              {t('Гажиг засал, цайруулалтын дараах инээмсэглэл хэрхэн өөрчлөгдөхийг харуулсан жишээ.')}
            </p>
            <a href="/results" className="gi-btn" style={{ marginTop: 36 }}>
              {t('Бүх үр дүнг үзэх')}
            </a>
          </div>
          <div style={{ gridColumn: 'span 7' }}>
            <div
              className="gi-wipe gi-photo"
              style={{ position: 'relative', aspectRatio: '4 / 3', overflow: 'hidden', background: 'var(--gi-card)' }}
            >
              <img src="/media/site/smile-before.jpg" alt={t('Эмчилгээний өмнөх шүд (жишээ)')} style={WIPE_IMG} />
              <img
                className="gi-wipe-top"
                src="/media/site/smile-after.jpg"
                alt={t('Эмчилгээний дараах шүд (жишээ)')}
                style={WIPE_IMG}
              />
              <div className="gi-wipe-line" aria-hidden />
            </div>
          </div>
        </div>
      </Section>

      <ReviewsSection />

      <AppSection shots={media.app} />

      <BookSteps />
    </>
  );
}

const WIPE_IMG = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  display: 'block',
} as const;

const CARE: { icon: IconName; title: string; text: string }[] = [
  { icon: 'xray', title: 'Дижитал рентген', text: 'Зураг шууд гарч, зөвшөөрсөн зургийг та апп-аасаа харна.' },
  { icon: 'drop', title: 'Ариутгал', text: 'Багаж бүрийг эмчилгээний дараа дэглэмийн дагуу ариутгана.' },
  { icon: 'shield', title: 'Нэг удаагийн хэрэгсэл', text: 'Бээлий, цорго, аяга зэргийг өвчтөн бүрд шинээр хэрэглэнэ.' },
];

/** "Эмчилгээний өрөө": a large room photo, what keeps treatment safe, and two smaller photos. */
function TreatmentRoom() {
  const t = useT();
  return (
    <Section>
      <div
        className="gi-g gi-stk gi-g12"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(12,minmax(0,1fr))', gap: 24, alignItems: 'center' }}
      >
        <Photo {...ROOM_PHOTOS.treatment} style={{ gridColumn: 'span 7', height: 'clamp(280px, 34vw, 460px)' }} />
        <div className="gi-reveal" style={{ gridColumn: 'span 5', display: 'flex', flexDirection: 'column', gap: 22 }}>
          <span className="gi-mu" style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.04em' }}>
            {t('ЭМЧИЛГЭЭНИЙ ӨРӨӨ')}
          </span>
          <H2>{t('Цэвэр, аюулгүй, орчин үеийн')}</H2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 18 }}>
            {CARE.map((c, i) => (
              <li
                key={c.title}
                className="gi-glass gi-pop"
                style={{ ...cssVars({ '--i': i }), display: 'flex', gap: 16, padding: 18, borderRadius: 22 }}
              >
                <IconTile name={c.icon} />
                <div>
                  <h3 style={{ fontSize: 18, fontWeight: 800 }}>{t(c.title)}</h3>
                  <p className="gi-mu" style={{ fontSize: 15, marginTop: 4 }}>
                    {t(c.text)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div
        className="gi-g gi-c2"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2,minmax(0,1fr))',
          gridAutoRows: 240,
          gap: 24,
          marginTop: 24,
        }}
      >
        <Photo {...ROOM_PHOTOS.xray} />
        <Photo {...ROOM_PHOTOS.sterile} />
      </div>
    </Section>
  );
}
