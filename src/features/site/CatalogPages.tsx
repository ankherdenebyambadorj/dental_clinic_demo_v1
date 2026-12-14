import { useState } from 'react';
import { DoctorCard, Loading, priceText, ServiceCard } from './SiteCards';
import { BookBand, H2, PageHero, Section } from './SiteFrame';
import { Icon, IconTile } from './Icons';
import type { SiteData } from './useSiteData';
import { useDoctorNearest } from './useSiteMedia';

export function ServicesPage({ data }: { data: SiteData }) {
  const o = data.options;
  return (
    <>
      <PageHero title="Үйлчилгээ" lead="Үзлэгээс имплант хүртэл нэг дор. Үнэ, үргэлжлэх хугацааг урьдчилан харна." />
      <Section top={44}>
        {!o && <Loading error={data.error} />}
        {o?.services.length === 0 && <p className="gi-mu">Одоогоор үйлчилгээ бүртгэгдээгүй байна.</p>}
        <div
          className="gi-g gi-c4w"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 20 }}
        >
          {o?.services.map((s, i) => (
            <ServiceCard key={s.id} service={s} index={i} />
          ))}
        </div>
      </Section>
      <BookBand
        title="Аль үйлчилгээ танд тохирохыг мэдэхгүй байна уу?"
        text="Үзлэгт ирээрэй. Эмч шалгаад, танд тохирох эмчилгээг тайлбарлаж өгнө."
      />
    </>
  );
}

const ALL = 'all';

export function DoctorsPage({ data }: { data: SiteData }) {
  const o = data.options;
  const [branch, setBranch] = useState(ALL);
  const nearest = useDoctorNearest();
  const doctors = o?.doctors.filter((d) => branch === ALL || d.branchId === branch) ?? [];
  const chips = o && o.branches.length > 1 ? [{ id: ALL, name: 'Бүх салбар' }, ...o.branches] : [];
  return (
    <>
      <PageHero title="Эмч нар" lead="Салбараа сонгоод өөрт тохирох эмчийг үзээрэй.">
        {chips.length > 0 && (
          <div
            className="gi-rise"
            role="group"
            aria-label="Салбараар шүүх"
            style={{ marginTop: 40, display: 'flex', flexWrap: 'wrap', gap: 12 }}
          >
            {chips.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={branch === c.id}
                className={branch === c.id ? 'gi-chip gi-sel' : 'gi-chip'}
                onClick={() => setBranch(c.id)}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
      </PageHero>
      <Section top={36}>
        {!o && <Loading error={data.error} />}
        {o && doctors.length === 0 && <p className="gi-mu">Энэ салбарт эмч бүртгэгдээгүй байна.</p>}
        <div
          className="gi-g gi-m2 gi-c3"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 24 }}
        >
          {o &&
            doctors.map((d, i) => (
              <DoctorCard key={d.id} doctor={d} options={o} index={i} nearest={nearest.get(d.id)} />
            ))}
        </div>
      </Section>
      <BookBand
        title="Эмчээ сонгоод цаг захиал"
        text="Захиалгын үеэр эмчээ сонгох, эсвэл «Аль ч эмч» гэж сонгож болно."
      />
    </>
  );
}

const FAQ = [
  [
    'Цагаа хэрхэн захиалах вэ?',
    'Вэбсайтаас салбар, эмч, цагаа сонгоод нэр, утсаа үлдээнэ. Ресепшн утсаар баталгаажуулна.',
  ],
  [
    'Цагаа цуцлах, солих боломжтой юу?',
    'Өвчтөний апп-аас эсвэл ресепшнд залгаж цуцлах, солих боломжтой. Цаг ойртсон бол ресепшнээр дамжуулна.',
  ],
  [
    'Эмчилгээ өвдөлттэй юу?',
    'Эмч эхлэхийн өмнө тайлбарлаж, шаардлагатай үед мэдээгүйжүүлнэ. Өвдөж байвал хэзээ ч хэлж болно.',
  ],
  ['Рентген зургаа хаанаас харах вэ?', 'Эмч зөвшөөрсний дараа таны өвчтөний апп-д харагдана.'],
  ['Төлбөрөө хэрхэн төлөх вэ?', 'Ресепшнд бэлэн, картаар эсвэл дансаар төлнө. Төлсөн дүн таны апп-д бүртгэгдэнэ.'],
] as const;

export function PricingPage({ data }: { data: SiteData }) {
  const o = data.options;
  return (
    <>
      <PageHero
        title="Ил тод үнэ"
        lead="Эмчилгээний үнийг эхлэхээс өмнө мэднэ. Нэмэлт зардал гарвал эмч танд урьдчилан хэлнэ."
      />
      <Section top={56}>
        <div className="gi-reveal" style={{ marginBottom: 36 }}>
          <H2>Бүх үйлчилгээний үнэ</H2>
          <p className="gi-mu" style={{ marginTop: 12 }}>
            Үнэ нь эмчилгээний нарийвчлалаас хамаарч өөрчлөгдөж болно. Эмч үзлэгийн дараа баталгаажуулна.
          </p>
        </div>
        {!o && <Loading error={data.error} />}
        {o && (
          <div className="gi-reveal" style={{ overflowX: 'auto' }}>
            <table className="gi-pl" data-testid="price-table">
              <thead>
                <tr>
                  <th scope="col" style={{ width: '46%' }}>
                    Үйлчилгээ
                  </th>
                  <th scope="col" className="gi-pl-min" style={{ width: '20%' }}>
                    Хугацаа
                  </th>
                  <th scope="col" style={{ width: '34%', textAlign: 'right' }}>
                    Үнэ
                  </th>
                </tr>
              </thead>
              <tbody>
                {o.services.map((s) => (
                  <tr key={s.id}>
                    <th scope="row" style={{ fontWeight: 700 }}>
                      {s.name}
                    </th>
                    <td className="gi-pl-min">{s.minutes} мин</td>
                    <td style={{ textAlign: 'right', fontWeight: 800 }}>{priceText(s.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div
          className="gi-reveal gi-glass"
          style={{
            marginTop: 24,
            padding: '22px 28px',
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            borderRadius: 22,
          }}
        >
          <IconTile name="wallet" size={44} />
          <span style={{ fontWeight: 700, color: '#112D4E', fontSize: 17 }}>Бэлэн, картаар эсвэл дансаар төлнө.</span>
        </div>
      </Section>
      <Section top={112}>
        <div
          className="gi-g gi-stk gi-g12"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(12,minmax(0,1fr))', gap: 24, alignItems: 'start' }}
        >
          <div className="gi-reveal" style={{ gridColumn: 'span 4' }}>
            <H2>Түгээмэл асуулт</H2>
            <p className="gi-mu" style={{ marginTop: 14 }}>
              Хариулт олдохгүй бол ресепшнд залгаарай.
            </p>
          </div>
          <div
            className="gi-reveal"
            style={{ gridColumn: 'span 8', display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            {FAQ.map(([q, a]) => (
              <details key={q} className="gi-faq gi-glass">
                <summary style={{ fontWeight: 800, fontSize: 19, color: '#112D4E' }}>
                  {q}
                  <Icon name="down" className="gi-chev" />
                </summary>
                <p className="gi-mu" style={{ marginTop: 12, fontSize: 16 }}>
                  {a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </Section>
      <BookBand text="Үнийг мэдсэн бол одоо цагаа сонгоорой." />
    </>
  );
}
