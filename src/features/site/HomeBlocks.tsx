import { useT } from './i18n';
import { Icon, IconTile, type IconName } from './Icons';
import { BOOK_URL, cssVars, H2, Orb, Section } from './SiteFrame';

export function Stat({ value, label, first = false }: { value: number; label: string; first?: boolean }) {
  const t = useT();
  return (
    <div
      className="gi-stat"
      style={{ textAlign: 'center', padding: '0 16px', borderLeft: first ? undefined : '1px solid var(--gi-rule)' }}
    >
      <div
        className="gi-stat-n"
        style={{ fontSize: 52, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1, color: 'var(--gi-ink)' }}
      >
        {value}
      </div>
      <div className="gi-mu" style={{ fontSize: 16, marginTop: 6 }}>
        {t(label)}
      </div>
    </div>
  );
}

export function SectionHead(props: { title: string; text: string; link?: { href: string; label: string } }) {
  const t = useT();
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
        <H2>{t(props.title)}</H2>
        <p className="gi-mu" style={{ marginTop: 12, maxWidth: 520 }}>
          {t(props.text)}
        </p>
      </div>
      {props.link && (
        <a
          href={props.link.href}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontWeight: 700,
            color: 'var(--gi-accent-text)',
          }}
        >
          {t(props.link.label)}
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

export function WhyUs() {
  const t = useT();
  return (
    <section
      style={{
        position: 'relative',
        marginTop: 'calc(100px*var(--sx))',
        background: 'var(--gi-deep)',
        color: '#fff',
        borderRadius: 'calc(56px*var(--rs))',
        overflow: 'hidden',
      }}
    >
      <Orb size={560} color="var(--gi-orb-1)" opacity={0.5} style={{ left: -160, top: -180 }} />
      <Orb size={520} color="var(--gi-orb-2)" opacity={0.5} style={{ right: -140, bottom: -200 }} delay="-9s" />
      <div
        className="gi-pad"
        style={{ position: 'relative', maxWidth: 1280, margin: '0 auto', padding: 'calc(88px*var(--sx)) 40px' }}
      >
        <div className="gi-reveal" style={{ maxWidth: 640 }}>
          <H2 light>{t('Яагаад бид гэж?')}</H2>
          <p className="gi-mud" style={{ marginTop: 14 }}>
            {t('Цаг захиалгаас эхлээд төлбөр хүртэл бүх зүйл тань ил, ойлгомжтой байна.')}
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
              <h3 style={{ fontSize: 22, fontWeight: 800 }}>{t(r.title)}</h3>
              <p className="gi-mud" style={{ fontSize: 16 }}>
                {t(r.text)}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function BookSteps() {
  const t = useT();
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
          background: 'var(--gi-banner)',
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
            <H2 light>{t('Цагаа нэг минутад захиал')}</H2>
            <p style={{ marginTop: 16, fontSize: 18, maxWidth: 460 }}>
              {t(
                'Салбар, эмч, цагаа сонгоод нэр, утсаа үлдээхэд л хангалттай. Сул цаг сонгосон тул захиалга шууд баталгаажна.',
              )}
            </p>
            <a href={BOOK_URL} className="gi-btn gi-btn-w" style={{ marginTop: 32 }}>
              {t('Цаг захиалах')}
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
                    background: 'var(--gi-card)',
                    color: 'var(--gi-ink)',
                    display: 'grid',
                    placeItems: 'center',
                    fontWeight: 800,
                  }}
                >
                  {i + 1}
                </span>
                <span style={{ fontWeight: 700, fontSize: 18 }}>{t(label)}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Section>
  );
}
