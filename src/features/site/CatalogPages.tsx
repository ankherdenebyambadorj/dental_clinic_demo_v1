import { useState, type ReactNode } from 'react';
import { bookHref } from '../booking/prefill';
import { useLang, useT } from './i18n';
import { Icon, IconBox, serviceIcon } from './Icons';
import { priceFrom } from './nearest';
import { DoctorCard, ServiceCard } from './SiteCards';
import { PromotionsSection } from './SiteExtras';
import { Eyebrow, Loading } from './SiteFrame';
import type { SiteData } from './useSiteData';
import { useDoctorNearest } from './useSiteMedia';

function PageHead(props: { eyebrow: string; title: string; lead: string; children?: ReactNode }) {
  return (
    <section className="s-wrap s-hero">
      <div className="s-between">
        <div>
          <Eyebrow>{props.eyebrow}</Eyebrow>
          <h1 className="s-h1">{props.title}</h1>
          <p className="s-lead">{props.lead}</p>
        </div>
        {props.children}
      </div>
    </section>
  );
}

/** /services: every service as a design card (page 2's cards, all of them). */
export function ServicesPage({ data }: { data: SiteData }) {
  const o = data.options;
  const t = useT();
  return (
    <>
      <PageHead
        eyebrow={t('Үйлчилгээ')}
        title={t('Үйлчилгээ')}
        lead={t('Үнэ, хугацааг урьдчилан хараад шууд цаг захиална.')}
      />
      <section className="s-wrap s-sec-sm">
        {!o && <Loading error={data.error} />}
        {o?.services.length === 0 && <p className="s-mu">{t('Одоогоор үйлчилгээ бүртгэгдээгүй байна.')}</p>}
        <div className="s-grid s-g4">
          {o?.services.map((s, i) => (
            <ServiceCard key={s.id} service={s} index={i} />
          ))}
        </div>
      </section>
    </>
  );
}

const ALL = 'all';

/** /dentists: design page 4's doctors, every one, with the branch filter. */
export function DoctorsPage({ data }: { data: SiteData }) {
  const o = data.options;
  const [branch, setBranch] = useState(ALL);
  const nearest = useDoctorNearest();
  const t = useT();
  const doctors = o?.doctors.filter((d) => branch === ALL || d.branchId === branch) ?? [];
  const chips = o && o.branches.length > 1 ? [{ id: ALL, name: t('Бүх салбар') }, ...o.branches] : [];
  return (
    <>
      <PageHead
        eyebrow={t('Эмч нар')}
        title={t('Манай эмч нар')}
        lead={t('Эмчээ өөрөө сонгоод, тухайн эмчийн сул цагаас захиална.')}
      />
      <section className="s-wrap s-sec-sm">
        {chips.length > 0 && (
          <div
            className="s-row"
            role="group"
            aria-label={t('Салбараар шүүх')}
            style={{ flexWrap: 'wrap', marginBottom: 20 }}
          >
            {chips.map((c) => (
              <button
                key={c.id}
                type="button"
                className="s-chip"
                aria-pressed={branch === c.id}
                onClick={() => setBranch(c.id)}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
        {!o && <Loading error={data.error} />}
        {o && doctors.length === 0 && <p className="s-mu">{t('Энэ салбарт эмч бүртгэгдээгүй байна.')}</p>}
        <div className="s-grid s-g4">
          {o && doctors.map((d) => <DoctorCard key={d.id} doctor={d} options={o} nearest={nearest.get(d.id)} />)}
        </div>
      </section>
    </>
  );
}

/** /pricing: design page 8 "Үнийн жагсаалт" with search. */
export function PricingPage({ data }: { data: SiteData }) {
  const o = data.options;
  const t = useT();
  const { lang } = useLang();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const rows = o?.services.filter((s) => !q || s.name.toLowerCase().includes(q)) ?? [];
  return (
    <>
      <PageHead
        eyebrow={t('Үнэ')}
        title={t('Үнийн жагсаалт')}
        lead={t('Үнэ ₮-өөр. Эцсийн үнийг эмч үзлэгийн дараа тодорхойлно.')}
      >
        <label className="s-search" style={{ width: 'min(320px, 100%)' }}>
          <Icon name="search" size={18} />
          <input
            className="s-field"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('Үйлчилгээ хайх')}
            aria-label={t('Үйлчилгээ хайх')}
          />
        </label>
      </PageHead>
      <PromotionsSection />
      <section className="s-wrap s-sec-sm">
        {!o && <Loading error={data.error} />}
        {o && (
          <div className="s-card s-pad" style={{ overflowX: 'auto' }}>
            <table className="s-table" data-testid="price-table">
              <thead>
                <tr>
                  <th scope="col">{t('Үйлчилгээ')}</th>
                  <th scope="col" className="s-hide-phone">
                    {t('Хугацаа')}
                  </th>
                  <th scope="col">{t('Үнэ')}</th>
                  <th scope="col" className="s-hide-phone">
                    <span className="sr-only">{t('Захиалах')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s, i) => (
                  <tr key={s.id}>
                    <th scope="row">
                      <a href={`/services/${s.id}`} className="s-row s-b">
                        <IconBox name={serviceIcon(s.name, i)} size="sm" />
                        <span>
                          {s.name}
                          <span className="s-tiny s-mu s-only-phone" style={{ fontWeight: 400 }}>
                            {s.minutes} {t('мин')}
                          </span>
                        </span>
                      </a>
                    </th>
                    <td className="s-hide-phone">
                      {s.minutes} {t('мин')}
                    </td>
                    <td className="s-b">{priceFrom(s.price, lang)}</td>
                    <td className="s-end s-hide-phone">
                      <a href={bookHref({ service: s.id })} className="s-btn3 s-btn-sm">
                        {t('Захиалах')}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && <p className="s-mu s-small">{t('Хайлтад тохирох үйлчилгээ алга.')}</p>}
          </div>
        )}
        <p className="s-row s-small s-mu" style={{ marginTop: 16 }}>
          <Icon name="info" size={18} />
          {t('Төлбөрийг эмнэлэг дээр, үзлэгийн дараа төлнө. Бэлэн, картаар эсвэл дансаар.')}
        </p>
      </section>
    </>
  );
}
