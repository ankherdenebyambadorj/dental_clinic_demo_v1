import type { Clinic } from '../clinic/useClinic';
import { useT } from './i18n';
import { CountUp } from './CountUp';
import { Icon } from './Icons';
import { SceneArt, smileArt, type SceneKind } from './SceneArt';
import { CompareSlider, Picture } from './SiteCards';
import { FaqList, ReviewsSection } from './SiteExtras';
import { Eyebrow } from './SiteFrame';
import type { SiteData } from './useSiteData';
import { useSiteMedia, type SiteImage, type SiteResult } from './useSiteMedia';

/** The clinic's own photos, small first and lazy. */
export function GalleryGrid({ images }: { images: SiteImage[] }) {
  const t = useT();
  return (
    <div className="s-grid s-g3" data-testid="site-gallery">
      {images.map((img) => (
        <figure key={img.id} className="s-photo" style={{ margin: 0, aspectRatio: '4 / 3' }}>
          <img
            src={img.thumbUrl}
            srcSet={`${img.thumbUrl} 600w, ${img.url} ${img.width}w`}
            sizes="(max-width: 699px) 100vw, 33vw"
            width={img.width}
            height={img.height}
            alt={img.caption || t('Эмнэлгийн зураг')}
            loading="lazy"
            decoding="async"
          />
        </figure>
      ))}
    </div>
  );
}

/** The patient app pictures the admin uploaded, with a link to /app. */
function AppSection({ shots }: { shots: SiteImage[] }) {
  const t = useT();
  if (shots.length === 0) return null;
  return (
    <section className="s-wrap s-sec">
      <div className="s-card s-pad-lg s-split" data-testid="site-app">
        <div>
          <h2 className="s-h2" style={{ marginTop: 0 }}>
            {t('Цагаа утаснаасаа удирдаарай')}
          </h2>
          <p className="s-lead">{t('Цагаа харах, шилжүүлэх, цуцлах, эмчилгээ, төлбөрөө харах.')}</p>
          <a href="/app" className="s-btn" style={{ marginTop: 20 }}>
            {t('Аппаа нээх')} <Icon name="right" size={18} />
          </a>
        </div>
        <div className="s-row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          {shots.slice(0, 3).map((s) => (
            <img
              key={s.id}
              src={s.thumbUrl}
              alt={s.caption || t('Аппын зураг')}
              loading="lazy"
              style={{ width: 150, borderRadius: 20, boxShadow: 'var(--s-shadow)' }}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

/** /about: design page 9 (tablet 23, phone 38). Numbers come from real counts. */
export function AboutPage({ clinic, data }: { clinic: Clinic; data: SiteData }) {
  const t = useT();
  const media = useSiteMedia();
  const o = data.options;
  const photo = (i: number) => media.gallery[i]?.thumbUrl ?? null;
  const stats = o
    ? [
        { n: o.branches.length, label: 'салбар' },
        { n: o.doctors.length, label: 'эмч' },
        { n: o.services.length, label: 'үйлчилгээ' },
      ]
    : [];
  return (
    <>
      <section className="s-wrap s-hero">
        <div className="s-split">
          <div>
            <Eyebrow>{t('Бидний тухай')}</Eyebrow>
            <h1 className="s-h1">{t('Таны инээмсэглэлд зориулсан эмнэлэг')}</h1>
            <p className="s-lead">
              {clinic.name} {t('— шүдний эмнэлэг. Сул цагаа онлайнаар хараад захиална, үнэ нь урьдчилан ил тод.')}
            </p>
            <div className="s-grid s-g3" style={{ marginTop: 28 }} data-testid="about-stats">
              {stats.map((s) => (
                <div key={s.label} className="s-card s-pad" style={{ padding: 18 }}>
                  <div className="s-b" style={{ fontSize: 30, color: 'var(--s-link)' }}>
                    <CountUp value={s.n} />
                  </div>
                  <div className="s-small s-mu">{t(s.label)}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="s-grid s-g2" style={{ gridAutoRows: 170 }}>
            <div style={{ gridRow: 'span 2' }}>
              <AboutTile src={photo(0)} scene="clinic" tall />
            </div>
            <AboutTile src={photo(1)} scene="chair" />
            <AboutTile src={photo(2)} scene="care" />
          </div>
        </div>
      </section>
      <section className="s-wrap s-sec">
        <h2 className="s-h2">{t('Түгээмэл асуулт')}</h2>
        <div style={{ marginTop: 20 }}>
          <FaqList columns={2} limit={6} emptyText={t('Асуух зүйлээ ресепшнээс асуугаарай.')} />
        </div>
      </section>
      {media.gallery.length > 0 && (
        <section className="s-wrap s-sec">
          <h2 className="s-h2">{t('Манай орчин')}</h2>
          <div style={{ marginTop: 20 }}>
            <GalleryGrid images={media.gallery} />
          </div>
        </section>
      )}
      <AppSection shots={media.app} />
      <ReviewsSection />
    </>
  );
}

/** The clinic's own photo, or a drawing in the hero style until one is uploaded. */
function AboutTile({ src, scene, tall = false }: { src: string | null; scene: SceneKind; tall?: boolean }) {
  if (src) return <Picture src={src} label="Эмнэлгийн зураг" tall={tall} />;
  return (
    <figure
      className="s-photo"
      style={{ minHeight: tall ? 300 : 140, height: '100%', margin: 0 }}
      data-testid="about-art"
    >
      <SceneArt kind={scene} />
    </figure>
  );
}

function RealResults({ results }: { results: SiteResult[] }) {
  return (
    <div className="s-grid s-g2" data-testid="site-results">
      {results.map((r) => (
        <div key={r.id} className="s-card" style={{ padding: 12 }}>
          <CompareSlider before={r.beforeUrl} after={r.afterUrl} label={r.title} example={false} />
          <h3 className="s-h3" style={{ padding: '12px 8px 4px' }}>
            {r.title}
          </h3>
        </div>
      ))}
    </div>
  );
}

/** /results: before and after pictures (published with the patient's written consent) and the rooms. */
export function ResultsPage() {
  const media = useSiteMedia();
  const t = useT();
  return (
    <>
      <section className="s-wrap s-hero">
        <Eyebrow>{t('Үр дүн')}</Eyebrow>
        <h1 className="s-h1">{t('Үр дүн ба манай орчин')}</h1>
        <p className="s-lead">{t('Эмчилгээний өмнөх болон дараах өөрчлөлт, мөн таныг угтах тайван орчин.')}</p>
      </section>
      <section className="s-wrap s-sec-sm">
        {media.results.length > 0 ? (
          <>
            <RealResults results={media.results} />
            <p className="s-small s-mu" style={{ marginTop: 14 }}>
              {t('Өвчтөний бичгээр өгсөн зөвшөөрлөөр байршуулсан зураг.')}
            </p>
          </>
        ) : (
          <div className="s-split">
            <div className="s-card" style={{ padding: 12 }}>
              <CompareSlider
                before={smileArt('before')}
                after={smileArt('after')}
                label={t('Гажиг засал, цайруулалт')}
              />
            </div>
            <div>
              <h2 className="s-h2">{t('Эмчилгээний өмнө, дараа')}</h2>
              <p className="s-lead">
                {t(
                  'Зураасыг чирж, өөрчлөлтийг харна уу. Эдгээр нь зурмал жишээ. Бодит өвчтөний зургийг зөвхөн тухайн хүний бичгээр өгсөн зөвшөөрлөөр байршуулна.',
                )}
              </p>
            </div>
          </div>
        )}
      </section>
      {media.gallery.length > 0 && (
        <section className="s-wrap s-sec">
          <h2 className="s-h2">{t('Манай орчин')}</h2>
          <div style={{ marginTop: 20 }}>
            <GalleryGrid images={media.gallery} />
          </div>
        </section>
      )}
    </>
  );
}
