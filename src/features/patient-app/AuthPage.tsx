import type { ReactNode } from 'react';
import type { Clinic } from '../clinic/useClinic';
import { Eyebrow, SiteShell, telHref } from '../site/SiteFrame';
import { IconBox, type IconName } from '../site/Icons';

const POINTS: { icon: IconName; text: string }[] = [
  { icon: 'calendar', text: 'Цагаа нэг дор харах' },
  { icon: 'clock', text: 'Шилжүүлэх, цуцлахад хялбар' },
  { icon: 'bell', text: 'SMS сануулга авах' },
];

/** Design page 13 (27, 42): "Цагаа хялбар удирдаарай" on the left, the sign-in card on the right. */
export function AuthPage(props: { clinic: Clinic; title?: string; lead?: string; children: ReactNode }) {
  return (
    <SiteShell clinic={props.clinic} active={null} stickyBook={false}>
      <section className="s-wrap s-hero">
        <div className="s-split">
          <div>
            <Eyebrow>Нэвтрэх</Eyebrow>
            <h1 className="s-h1">Цагаа хялбар удирдаарай</h1>
            <p className="s-lead">Нэвтэрснээр захиалсан цагаа харах, шилжүүлэх, цуцлах боломжтой.</p>
            <div style={{ display: 'grid', gap: 12, marginTop: 24, maxWidth: 380 }}>
              {POINTS.map((p) => (
                <div key={p.text} className="s-card s-row" style={{ padding: '12px 14px' }}>
                  <IconBox name={p.icon} size="sm" />
                  <span className="s-b s-small">{p.text}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="s-card s-pad-lg" style={{ display: 'grid', gap: 16 }}>
            <div>
              <h2 className="s-h2" style={{ margin: 0, fontSize: 28 }}>
                {props.title ?? 'Нэвтрэх'}
              </h2>
              {props.lead && <p className="s-small s-mu">{props.lead}</p>}
            </div>
            {props.children}
          </div>
        </div>
      </section>
    </SiteShell>
  );
}

export function AuthButton(props: {
  onClick: () => void;
  children: ReactNode;
  variant?: 'primary' | 'ghost';
  type?: 'button' | 'submit';
  disabled?: boolean;
}) {
  return (
    <button
      type={props.type ?? 'button'}
      disabled={props.disabled}
      onClick={props.onClick}
      className={`${props.variant === 'ghost' ? 's-btn2' : 's-btn'} s-btn-block`}
    >
      {props.children}
    </button>
  );
}

export function AuthPhone({ clinic }: { clinic: Clinic }) {
  if (!clinic.phone) return null;
  return (
    <p className="s-small s-mu" style={{ textAlign: 'center' }}>
      Ресепшн:{' '}
      <a className="s-b s-link" href={telHref(clinic.phone)}>
        {clinic.phone}
      </a>
    </p>
  );
}

/** Never an empty page while the session loads. */
export function AuthLoading({ clinic }: { clinic: Clinic }) {
  return (
    <AuthPage clinic={clinic}>
      <p className="s-mu" role="status">
        Ачаалж байна…
      </p>
    </AuthPage>
  );
}

export function AuthError(props: { clinic: Clinic; message: string; code: string; onRetry: () => void }) {
  return (
    <AuthPage clinic={props.clinic}>
      <p className="s-alert" role="alert">
        {props.message}
      </p>
      <AuthButton onClick={props.onRetry}>Дахин оролдох</AuthButton>
      <p className="s-tiny s-mu">Алдааны код: {props.code}</p>
    </AuthPage>
  );
}
