import type { Clinic } from '../clinic/useClinic';
import { useT } from './i18n';
import { IconTile, type IconName } from './Icons';
import { CompareSlider, Photo, ROOM_PHOTOS } from './SiteCards';
import { GalleryGrid, RealResults } from './SiteMedia';
import { useSiteMedia } from './useSiteMedia';
import { BOOK_URL, BookBand, cssVars, H2, Orb, PageHero, Section } from './SiteFrame';

const ABOUT_LEAD =
  '{name} бол орчин үеийн тоног төхөөрөмж, мэргэшсэн эмч нарыг тайван, халамжтай хандлагатай хослуулсан шүдний эмнэлэг.';

const VALUES: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'shield',
    title: 'Аюулгүй байдал',
    text: 'Багаж хэрэгслийг хатуу дэглэмээр ариутгаж, нэг удаагийн хэрэгслийг зөв хэрэглэнэ.',
  },
  {
    icon: 'heart',
    title: 'Хүндэтгэл',
    text: 'Таны цаг, асуулт, мэдрэмжийг эхэнд тавина. Эмчилгээг тайлбарлаж, таны зөвшөөрлийг авч эхэлнэ.',
  },
  {
    icon: 'check',
    title: 'Чанар',
    text: 'Эмчилгээ бүрийг туршлагатай эмч хийж, дараа нь хяналтад авч, үр дүнг тань хамт шалгана.',
  },
];

const TECH: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'xray',
    title: 'Дижитал рентген',
    text: 'Зураг шууд гарч, эмч тайлбарлана. Зөвшөөрсөн зургийг та апп-аасаа харна.',
  },
  { icon: 'drop', title: 'Хатуу ариутгал', text: 'Багаж бүрийг эмчилгээний өмнө, дараа нь дэглэмийн дагуу ариутгана.' },
  { icon: 'calendar', title: 'Цагийн систем', text: 'Онлайн захиалга шууд ресепшнд ирж, цаг давхцахгүй.' },
];

export function AboutPage({ clinic }: { clinic: Clinic }) {
  const branchNames = clinic.branches.map((b) => b.name);
  const t = useT();
  return (
    <>
      <Section top={64}>
        <div
          className="gi-g gi-g12"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(12,minmax(0,1fr))', gap: 24, alignItems: 'center' }}
        >
          <div className="gi-t7" style={{ gridColumn: 'span 6' }}>
            <h1
              className="gi-h1 gi-rise"
              style={{ fontSize: 58, lineHeight: 1.08, fontWeight: 800, letterSpacing: '-0.025em' }}
            >
              {t('Бид инээмсэглэлийг л бодно')}
            </h1>
            <p
              className="gi-rise gi-mu"
              style={{ ...cssVars({ '--d': '.12s' }), marginTop: 24, fontSize: 19, maxWidth: 520 }}
            >
              {t(ABOUT_LEAD).replace('{name}', clinic.name)}
            </p>
            <div className="gi-rise" style={{ ...cssVars({ '--d': '.24s' }), marginTop: 34 }}>
              <a className="gi-btn" href={BOOK_URL}>
                {t('Цаг захиалах')}
              </a>
            </div>
          </div>
          <div
            className="gi-rise gi-t5"
            style={{ ...cssVars({ '--d': '.2s' }), gridColumn: 'span 6', position: 'relative' }}
          >
            <div className="gi-zoom gi-photo" style={{ aspectRatio: '5 / 4', borderRadius: 'calc(40px*var(--rs))' }}>
              <img src="/media/site/team.jpg" alt={t('Эмч нарын баг (зурмал жишээ)')} />
            </div>
            {branchNames.length > 0 && (
              <div
                className="gi-glass gi-float gi-fixl"
                style={{
                  position: 'absolute',
                  left: -24,
                  bottom: 32,
                  padding: '16px 22px',
                  borderRadius: 22,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                }}
              >
                <IconTile name="pin" size={44} />
                <span style={{ lineHeight: 1.3, fontWeight: 800, fontSize: 16, color: 'var(--gi-ink)' }}>
                  {branchNames.map((n) => (
                    <span key={n} style={{ display: 'block' }}>
                      {n}
                    </span>
                  ))}
                </span>
              </div>
            )}
          </div>
        </div>
      </Section>
      <Section top={120}>
        <div className="gi-reveal" style={{ marginBottom: 44 }}>
          <H2>{t('Бидний үнэт зүйлс')}</H2>
        </div>
        <CardRow items={VALUES} />
      </Section>
      <section
        style={{
          position: 'relative',
          marginTop: 'calc(120px*var(--sx))',
          background: 'var(--gi-deep)',
          color: '#fff',
          borderRadius: 'calc(56px*var(--rs))',
          overflow: 'hidden',
        }}
      >
        <Orb size={540} color="var(--gi-orb-2)" opacity={0.48} style={{ right: -160, top: -180 }} />
        <Orb size={480} color="var(--gi-orb-1)" opacity={0.48} style={{ left: -140, bottom: -200 }} delay="-8s" />
        <div
          className="gi-pad"
          style={{ position: 'relative', maxWidth: 1280, margin: '0 auto', padding: 'calc(96px*var(--sx)) 40px' }}
        >
          <div className="gi-reveal" style={{ marginBottom: 48 }}>
            <H2 light>{t('Технологи')}</H2>
          </div>
          <CardRow items={TECH} dark />
        </div>
      </section>
      <BookBand text={t('Салбар, эмч, цагаа сонгоод нэр, утсаа үлдээхэд л хангалттай.')} />
    </>
  );
}

function CardRow({
  items,
  dark = false,
}: {
  items: { icon: IconName; title: string; text: string }[];
  dark?: boolean;
}) {
  const t = useT();
  return (
    <div className="gi-g gi-c3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 24 }}>
      {items.map((v, i) => (
        <div
          key={v.title}
          className={`${dark ? 'gi-dark' : 'gi-glass'} gi-card gi-pop`}
          style={{
            ...cssVars({ '--i': i }),
            padding: 'calc(36px*var(--cs))',
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
          }}
        >
          <IconTile name={v.icon} />
          <h3 style={{ fontSize: 23, fontWeight: 800 }}>{t(v.title)}</h3>
          <p className={dark ? 'gi-mud' : 'gi-mu'} style={{ fontSize: 16 }}>
            {t(v.text)}
          </p>
        </div>
      ))}
    </div>
  );
}

const PAIRS = [
  { title: 'Цайруулалт', before: '/media/site/whitening-before.jpg', after: '/media/site/whitening-after.jpg' },
  { title: 'Ломбо', before: '/media/site/filling-before.jpg', after: '/media/site/whitening-after.jpg' },
];

export function ResultsPage() {
  const media = useSiteMedia();
  const capSmall = { left: 10, bottom: 10, fontSize: 13, padding: '6px 12px 6px 8px' };
  const t = useT();
  return (
    <>
      <PageHero
        title={t('Үр дүн ба манай орчин')}
        lead={t('Эмчилгээний өмнөх болон дараах өөрчлөлт, мөн таныг угтах тайван орчин.')}
      />
      {media.results.length > 0 && (
        <Section top={56}>
          <RealResults results={media.results} />
          <p className="gi-mu" style={{ marginTop: 18, fontSize: 15 }}>
            {t('Өвчтөний бичгээр өгсөн зөвшөөрлөөр байршуулсан зураг.')}
          </p>
        </Section>
      )}
      <Section top={56}>
        <div
          className="gi-g gi-stk gi-g12"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(12,minmax(0,1fr))', gap: 24, alignItems: 'center' }}
        >
          <div className="gi-glass" style={{ gridColumn: 'span 8', padding: 14, borderRadius: 32 }}>
            <CompareSlider
              before="/media/site/smile-before.jpg"
              after="/media/site/smile-after.jpg"
              label={t('Гажиг засал, цайруулалт')}
            />
          </div>
          <div className="gi-reveal" style={{ gridColumn: 'span 4', paddingLeft: 16 }}>
            <h2 className="gi-h2s" style={{ fontSize: 32, lineHeight: 1.2, fontWeight: 800, letterSpacing: '-0.02em' }}>
              {t('Эмчилгээний өмнө, дараа')}
            </h2>
            <p className="gi-mu" style={{ marginTop: 16, fontSize: 17 }}>
              {t(
                'Зураасыг чирж, өөрчлөлтийг харна уу. Эдгээр нь зурмал жишээ. Бодит өвчтөний зургийг зөвхөн тухайн хүний бичгээр өгсөн зөвшөөрлөөр байршуулна.',
              )}
            </p>
          </div>
        </div>
      </Section>
      <Section top={112}>
        <div
          className="gi-g gi-c2"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 24 }}
        >
          {PAIRS.map((p, i) => (
            <div key={p.title} className="gi-glass gi-card gi-pop" style={{ ...cssVars({ '--i': i }), padding: 14 }}>
              <div
                className="gi-keep2 gi-c2"
                style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 12 }}
              >
                {(['before', 'after'] as const).map((k) => (
                  <div key={k} className="gi-zoom" style={{ aspectRatio: '4 / 3', borderRadius: 18 }}>
                    <img src={p[k]} alt={`${t(p.title)}: ${k === 'before' ? t('өмнө') : t('дараа')}`} loading="lazy" />
                    <span className="gi-cap" style={capSmall}>
                      <i />
                      {k === 'before' ? t('Өмнө') : t('Дараа')}
                    </span>
                  </div>
                ))}
              </div>
              <div
                style={{
                  padding: '20px 14px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <h3 style={{ fontSize: 20, fontWeight: 800 }}>{t(p.title)}</h3>
                <span className="gi-mu" style={{ fontSize: 14 }}>
                  {t('Жишээ зураг')}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Section>
      <Section top={112}>
        <div className="gi-reveal" style={{ marginBottom: 40 }}>
          <H2>{t('Манай орчин')}</H2>
          <p className="gi-mu" style={{ marginTop: 12, maxWidth: 560 }}>
            {t('Цэвэр, тайван, ойлгомжтой орчинд таныг угтана.')}
          </p>
        </div>
        <GalleryGrid
          images={media.gallery}
          fallback={
            <div
              className="gi-g gi-keep2 gi-ag gi-c4"
              style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gridAutoRows: 220, gap: 20 }}
            >
              <Photo {...ROOM_PHOTOS.reception} style={{ gridColumn: 'span 2', gridRow: 'span 2' }} />
              <Photo {...ROOM_PHOTOS.waiting} />
              <Photo {...ROOM_PHOTOS.treatment} style={{ gridRow: 'span 2' }} />
              <Photo {...ROOM_PHOTOS.kids} />
              <Photo {...ROOM_PHOTOS.xray} style={{ gridColumn: 'span 2' }} />
              <Photo {...ROOM_PHOTOS.sterile} style={{ gridColumn: 'span 2' }} />
            </div>
          }
        />
      </Section>
      <section
        style={{
          position: 'relative',
          marginTop: 'calc(120px*var(--sx))',
          background: 'var(--gi-deep)',
          color: '#fff',
          borderRadius: 'calc(56px*var(--rs))',
          overflow: 'hidden',
        }}
      >
        <Orb size={520} color="var(--gi-orb-2)" opacity={0.5} style={{ right: -140, top: -200 }} />
        <Orb size={460} color="var(--gi-orb-1)" opacity={0.45} style={{ left: -160, bottom: -220 }} delay="-6s" />
        <div
          className="gi-pad gi-reveal"
          style={{ position: 'relative', maxWidth: 1080, margin: '0 auto', padding: 'calc(110px*var(--sx)) 40px' }}
        >
          <p style={{ fontSize: 'clamp(28px,4vw,48px)', lineHeight: 1.15, fontWeight: 800, letterSpacing: '-0.02em' }}>
            {t('Инээмсэглэл бүр өөрийн түүхтэй. Таны түүхийн дараагийн хуудсыг хамт бичье.')}
          </p>
        </div>
      </section>
      <BookBand text={t('Салбар, эмч, цагаа сонгоод нэр, утсаа үлдээхэд л хангалттай.')} />
    </>
  );
}
