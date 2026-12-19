const INTRO_STEPS = ['Салбар, үйлчилгээ, эмч', 'Өдөр, цаг', 'Нэр, утас'];

/** Left panel: what the booking asks for, with the current group lit. Hidden on phones. */
export function BookingIntro({ index, done }: { index: number; done: boolean }) {
  const group = done ? 3 : index < 3 ? 0 : index < 5 ? 1 : 2;
  return (
    <div
      className="gi-hm"
      style={{
        gridColumn: 'span 5',
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 'calc(40px*var(--rs) + 8px)',
        padding: 'calc(48px*var(--bs) + 8px)',
        color: '#fff',
        background: 'linear-gradient(150deg,#112D4E 0%,#3F72AF 55%,#6A4CF0 100%)',
      }}
    >
      <h1 className="gi-h2" style={{ fontSize: 40, lineHeight: 1.12, fontWeight: 800, letterSpacing: '-0.02em' }}>
        Цагаа нэг минутад захиал
      </h1>
      <p style={{ marginTop: 14, fontSize: 17 }}>Нэвтрэх шаардлагагүй. Сул цагаа сонгоход захиалга шууд баталгаажна.</p>
      <ol style={{ marginTop: 32, display: 'flex', flexDirection: 'column', gap: 12, listStyle: 'none', padding: 0 }}>
        {INTRO_STEPS.map((label, i) => (
          <li
            key={label}
            aria-current={i === group ? 'step' : undefined}
            className="gi-dark"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              padding: '14px 18px',
              borderRadius: 20,
              background: i === group ? 'rgba(255,255,255,.26)' : 'rgba(255,255,255,.1)',
            }}
          >
            <span
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                background: '#fff',
                color: '#112D4E',
                display: 'grid',
                placeItems: 'center',
                fontWeight: 800,
                flex: 'none',
              }}
            >
              {i < group ? '✓' : i + 1}
            </span>
            <span style={{ fontWeight: 700, fontSize: 17 }}>{label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
