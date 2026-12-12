import type { CSSProperties } from 'react';
import type { Clinic } from '../clinic/useClinic';
import { Icon, IconTile, type IconName } from './Icons';
import { DoctorCard, Loading, Photo, ROOM_PHOTOS, ServiceCard } from './SiteCards';
import { BOOK_URL, cssVars, H2, Orb, Section } from './SiteFrame';
import type { SiteData } from './useSiteData';

const HEADLINE = ['Инээмсэглэлдээ', 'итгэлтэй', 'байх', 'тань', 'эндээс', 'эхэлнэ'];

export function HomePage({ clinic, data }: { clinic: Clinic; data: SiteData }) {
  const o = data.options;
  return (
    <>
      <Hero clinic={clinic} />
      {o && o.services.length > 0 && <Marquee items={o.services.map((s) => s.name)} />}
      {o && (
        <Section top={48}>
          <div
            className="gi-glass gi-g gi-pop"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', padding: '44px 12px' }}
          >
            <Stat value={o.branches.length} label="Салбар" first />
            <Stat value={o.doctors.length} label="Эмч" />
            <Stat value={o.services.length} label="Үйлчилгээ" />
          </div>
        </Section>
      )}

      <Section>
        <SectionHead
          title="Таны хэрэгтэй бүх эмчилгээ"
          text="Үзлэгээс имплант хүртэл нэг дор, нэг эмнэлэгт."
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
          <H2>Таныг тайван угтах орчин</H2>
          <p className="gi-mu" style={{ marginTop: 12 }}>
            Цэвэр, гэрэлтэй, том хүн бүрт мөн хүүхдэд тохирсон тав тухтай орчин.
          </p>
        </div>
        <div
          className="gi-g gi-ag gi-g12"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(12,minmax(0,1fr))', gridAutoRows: 260, gap: 24 }}
        >
          <Photo {...ROOM_PHOTOS.reception} style={{ gridColumn: 'span 7', gridRow: 'span 2' }} />
          <Photo {...ROOM_PHOTOS.waiting} style={{ gridColumn: 'span 5' }} />
          <Photo {...ROOM_PHOTOS.kids} style={{ gridColumn: 'span 5' }} />
        </div>
      </Section>

      <WhyUs />

      {o && o.doctors.length > 0 && (
        <Section>
          <SectionHead
            title="Манай эмч нар"
            text="Мэргэжлийн эмч нар таныг хүлээж байна."
            link={{ href: '/doctors', label: 'Бүх эмч нар' }}
          />
          <div
            className="gi-g gi-rail gi-c3"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 24 }}
          >
            {o.doctors.slice(0, 3).map((d, i) => (
              <DoctorCard key={d.id} doctor={d} options={o} index={i} />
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
            <H2>Өөрчлөлтийг нэг гүйлгэхэд хар</H2>
            <p className="gi-mu" style={{ marginTop: 14, maxWidth: 440 }}>
              Гажиг засал, цайруулалтын дараах инээмсэглэл хэрхэн өөрчлөгдөхийг харуулсан жишээ.
            </p>
            <a href="/results" className="gi-btn" style={{ marginTop: 36 }}>
              Бүх үр дүнг үзэх
            </a>
          </div>
          <div style={{ gridColumn: 'span 7' }}>
            <div
              className="gi-wipe gi-photo"
              style={{ position: 'relative', aspectRatio: '4 / 3', overflow: 'hidden', background: '#fff' }}
            >
              <img src="/media/site/smile-before.jpg" alt="Эмчилгээний өмнөх шүд (жишээ)" style={WIPE_IMG} />
              <img
                className="gi-wipe-top"
                src="/media/site/smile-after.jpg"
                alt="Эмчилгээний дараах шүд (жишээ)"
                style={WIPE_IMG}
              />
              <div className="gi-wipe-line" aria-hidden />
            </div>
          </div>
        </div>
      </Section>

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

function Hero({ clinic }: { clinic: Clinic }) {
  return (
    <Section top={48} bottom={56}>
      <div
        className="gi-g gi-g12"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(12,minmax(0,1fr))', gap: 24, alignItems: 'center' }}
      >
        <div className="gi-exit gi-t7" style={{ gridColumn: 'span 6' }}>
          <h1
            className="gi-h1"
            style={{ fontSize: 62, lineHeight: 1.1, fontWeight: 800, letterSpacing: '-0.025em' }}
            aria-label={HEADLINE.join(' ')}
          >
            {HEADLINE.map((w, i) => (
              <span key={w} aria-hidden>
                <span className="gi-wm">
                  <span className="gi-w" style={cssVars({ '--i': i })}>
                    {w}
                  </span>
                </span>{' '}
              </span>
            ))}
          </h1>
          <p
            className="gi-rise gi-mu gi-lead"
            style={{ ...cssVars({ '--d': '.7s' }), marginTop: 26, fontSize: 20, maxWidth: 500 }}
          >
            Орчин үеийн тоног төхөөрөмж, туршлагатай эмч нар, цагийн дагуу тайван үйлчилгээ.
          </p>
          <div
            className="gi-rise"
            style={{ ...cssVars({ '--d': '.85s' }), marginTop: 36, display: 'flex', flexWrap: 'wrap', gap: 14 }}
          >
            <a className="gi-btn" href={BOOK_URL}>
              Цаг захиалах
            </a>
            <a className="gi-ghost" href="/services">
              Үйлчилгээ үзэх
            </a>
          </div>
        </div>
        <ToothStage phone={clinic.phone} />
      </div>
    </Section>
  );
}

function ToothStage({ phone }: { phone: string | null }) {
  return (
    <div
      className="gi-stage gi-up"
      aria-hidden
      style={{ ...cssVars({ '--py': '-48px' }), gridColumn: 'span 6', position: 'relative', height: 600 }}
    >
      <div
        className="gi-spin"
        style={{
          position: 'absolute',
          left: 24,
          top: 30,
          width: 540,
          height: 540,
          borderRadius: '50%',
          border: '1.5px dashed rgba(63,114,175,.4)',
        }}
      />
      <div
        className="gi-glass"
        style={{
          position: 'absolute',
          left: 64,
          top: 70,
          width: 460,
          height: 460,
          borderRadius: '50%',
          background:
            'radial-gradient(circle at 35% 28%,rgba(255,255,255,.95),rgba(230,224,255,.7) 55%,rgba(187,225,250,.75))',
        }}
      />
      <div
        className="gi-glow"
        style={{
          position: 'absolute',
          left: 124,
          top: 150,
          width: 340,
          height: 340,
          borderRadius: '50%',
          background: '#6A4CF0',
          filter: 'blur(90px)',
          opacity: 0.5,
        }}
      />
      <div
        className="gi-float"
        style={{
          position: 'absolute',
          left: 149,
          top: 126,
          width: 290,
          height: 338,
          filter: 'drop-shadow(0 40px 40px rgba(63,72,175,.38))',
        }}
      >
        <svg viewBox="0 0 240 280" width="290" height="338">
          <defs>
            <linearGradient id="gtA" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#FFFFFF" />
              <stop offset=".58" stopColor="#E6E0FF" />
              <stop offset="1" stopColor="#BBE1FA" />
            </linearGradient>
            <linearGradient id="gtB" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity=".95" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M120 24c-28-18-78-10-92 30-12 34 6 62 14 94 8 34 8 92 36 92 22 0 18-52 42-52s20 52 42 52c28 0 28-58 36-92 8-32 26-60 14-94-14-40-64-48-92-30z"
            fill="url(#gtA)"
            stroke="rgba(255,255,255,.95)"
            strokeWidth="2"
          />
          <path d="M58 56c10-14 30-19 44-10" fill="none" stroke="url(#gtB)" strokeWidth="9" strokeLinecap="round" />
          <path
            d="M54 118c-3 22 1 42 6 60"
            fill="none"
            stroke="rgba(106,76,240,.2)"
            strokeWidth="7"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <FloatCard
        style={{ left: 0, top: 78 }}
        delay="-1s"
        icon="calendar"
        title="Онлайн захиалга"
        text="Цагаа өөрөө сонгоно"
      />
      <FloatCard style={{ right: 0, top: 268 }} delay="-3s" icon="check" title="Баталгаажлаа" />
      {phone && <FloatCard style={{ left: 10, bottom: 56 }} delay="-5s" icon="phone" title={phone} text="Ресепшн" />}
    </div>
  );
}

function FloatCard(props: { style: CSSProperties; delay: string; icon: IconName; title: string; text?: string }) {
  return (
    <div
      className="gi-glass gi-fp"
      style={{
        ...cssVars({ '--d': props.delay, '--py': '-80px' }),
        position: 'absolute',
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '14px 22px 14px 14px',
        borderRadius: 22,
        ...props.style,
      }}
    >
      <IconTile name={props.icon} size={44} />
      <span style={{ lineHeight: 1.3 }}>
        {props.text && <span style={{ display: 'block', fontSize: 13, color: '#4a5873' }}>{props.text}</span>}
        <span style={{ display: 'block', fontWeight: 800, fontSize: 17, color: '#112D4E' }}>{props.title}</span>
      </span>
    </div>
  );
}

function Marquee({ items }: { items: string[] }) {
  const pill = (m: string, key: string) => (
    <span
      key={key}
      className="gi-glass"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 12,
        padding: '14px 26px',
        borderRadius: 999,
        fontWeight: 700,
        fontSize: 17,
        color: '#112D4E',
        whiteSpace: 'nowrap',
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#6A4CF0' }} />
      {m}
    </span>
  );
  const mask = 'linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent)';
  return (
    <section aria-hidden style={{ position: 'relative', padding: '8px 0 24px' }}>
      <div style={{ overflow: 'hidden', WebkitMaskImage: mask, maskImage: mask }}>
        <div className="gi-marq" style={{ padding: '10px 0' }}>
          {items.map((m, i) => pill(m, `a${i}`))}
          {items.map((m, i) => pill(m, `b${i}`))}
        </div>
      </div>
    </section>
  );
}

function Stat({ value, label, first = false }: { value: number; label: string; first?: boolean }) {
  return (
    <div
      className="gi-stat"
      style={{ textAlign: 'center', padding: '0 16px', borderLeft: first ? undefined : '1px solid rgba(17,45,78,.12)' }}
    >
      <div
        className="gi-stat-n"
        style={{ fontSize: 52, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1, color: '#112D4E' }}
      >
        {value}
      </div>
      <div className="gi-mu" style={{ fontSize: 16, marginTop: 6 }}>
        {label}
      </div>
    </div>
  );
}

export function SectionHead(props: { title: string; text: string; link?: { href: string; label: string } }) {
  return (
    <div
      className="gi-reveal"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: 20,
        marginBottom: 44,
      }}
    >
      <div>
        <H2>{props.title}</H2>
        <p className="gi-mu" style={{ marginTop: 12, maxWidth: 520 }}>
          {props.text}
        </p>
      </div>
      {props.link && (
        <a
          href={props.link.href}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#6A4CF0' }}
        >
          {props.link.label}
          <Icon name="right" />
        </a>
      )}
    </div>
  );
}

const REASONS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'heart',
    title: 'Тайван, зөөлөн эмчилгээ',
    text: 'Эмч эмчилгээний явцыг урьдчилан тайлбарлаж, таныг асууж байж эхэлнэ.',
  },
  { icon: 'clock', title: 'Цагтаа үйлчилнэ', text: 'Цагийн хуваарьтай ажилладаг тул хүлээлгэд цаг алдахгүй.' },
  { icon: 'wallet', title: 'Ил тод үнэ', text: 'Үнийг эхлэхээс өмнө мэдэж, төлбөрөө өвчтөний апп-аасаа харна.' },
];

function WhyUs() {
  return (
    <section
      style={{
        position: 'relative',
        marginTop: 'calc(100px*var(--sx))',
        background: '#0B1020',
        color: '#fff',
        borderRadius: 'calc(56px*var(--rs))',
        overflow: 'hidden',
      }}
    >
      <Orb size={560} color="#3F72AF" opacity={0.5} style={{ left: -160, top: -180 }} />
      <Orb size={520} color="#6A4CF0" opacity={0.5} style={{ right: -140, bottom: -200 }} delay="-9s" />
      <div
        className="gi-pad"
        style={{ position: 'relative', maxWidth: 1280, margin: '0 auto', padding: 'calc(88px*var(--sx)) 40px' }}
      >
        <div className="gi-reveal" style={{ maxWidth: 640 }}>
          <H2 light>Яагаад бид гэж?</H2>
          <p className="gi-mud" style={{ marginTop: 14 }}>
            Цаг захиалгаас эхлээд төлбөр хүртэл бүх зүйл тань ил, ойлгомжтой байна.
          </p>
        </div>
        <div
          className="gi-g gi-c3"
          style={{ marginTop: 56, display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 24 }}
        >
          {REASONS.map((r, i) => (
            <div
              key={r.title}
              className="gi-dark gi-card gi-pop"
              style={{
                ...cssVars({ '--i': i }),
                padding: 'calc(32px*var(--cs))',
                display: 'flex',
                flexDirection: 'column',
                gap: 18,
              }}
            >
              <IconTile name={r.icon} />
              <h3 style={{ fontSize: 22, fontWeight: 800 }}>{r.title}</h3>
              <p className="gi-mud" style={{ fontSize: 16 }}>
                {r.text}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function BookSteps() {
  return (
    <Section bottom={112}>
      <div
        className="gi-pop"
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: 'calc(48px*var(--rs))',
          padding: 'calc(72px*var(--bs))',
          color: '#fff',
          background: 'linear-gradient(135deg,#112D4E 0%,#3F72AF 55%,#6A4CF0 100%)',
        }}
      >
        <Orb size={420} color="#fff" opacity={0.3} style={{ right: -100, top: -160 }} />
        <div
          className="gi-g gi-g12"
          style={{
            position: 'relative',
            display: 'grid',
            gridTemplateColumns: 'repeat(12,minmax(0,1fr))',
            gap: '40px 24px',
            alignItems: 'center',
          }}
        >
          <div style={{ gridColumn: 'span 6' }}>
            <H2 light>Цагаа нэг минутад захиал</H2>
            <p style={{ marginTop: 16, fontSize: 18, maxWidth: 460 }}>
              Салбар, эмч, цагаа сонгоод нэр, утсаа үлдээхэд л хангалттай. Ресепшн утсаар баталгаажуулна.
            </p>
            <a href={BOOK_URL} className="gi-btn gi-btn-w" style={{ marginTop: 32 }}>
              Цаг захиалах
            </a>
          </div>
          <ol
            className="gi-hm"
            style={{
              gridColumn: 'span 6',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              listStyle: 'none',
              margin: 0,
              padding: 0,
            }}
          >
            {['Салбар', 'Эмч', 'Цаг'].map((label, i) => (
              <li
                key={label}
                className="gi-dark"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 18,
                  padding: '18px 22px',
                  borderRadius: 22,
                  background: 'rgba(255,255,255,.14)',
                }}
              >
                <span
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    background: '#fff',
                    color: '#112D4E',
                    display: 'grid',
                    placeItems: 'center',
                    fontWeight: 800,
                  }}
                >
                  {i + 1}
                </span>
                <span style={{ fontWeight: 700, fontSize: 18 }}>{label}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Section>
  );
}
