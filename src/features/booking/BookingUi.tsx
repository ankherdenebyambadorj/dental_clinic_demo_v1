import type { ReactNode } from 'react';
import { Icon } from '../site/Icons';

/** The six steps of the Canva booking design. */
export const DESIGN_STEPS = ['Үйлчилгээ', 'Эмч', 'Өдөр', 'Цаг', 'Мэдээлэл', 'Баталгаажуулах'] as const;

/** One step card: "2. Эмч сонгох" with an optional line under it. */
export function Panel(props: {
  n: number;
  title: string;
  sub?: string | null;
  current: boolean;
  phoneHidden?: boolean;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`s-card s-pad s-book-panel${props.phoneHidden ? ' s-hide-phone' : ''}`}
      aria-current={props.current ? 'step' : undefined}
      data-testid={props.testId}
    >
      <h2 className="s-h3" style={{ fontSize: 18 }}>
        {props.n}. {props.title}
      </h2>
      {props.sub && <p className="s-tiny s-mu">{props.sub}</p>}
      <div className="s-book-body">{props.children}</div>
    </section>
  );
}

/** A choice with a radio circle on the right, as in the design lists. */
export function RadioRow(props: { selected: boolean; onClick: () => void; children: ReactNode; label?: string }) {
  return (
    <button
      type="button"
      className="s-option"
      aria-pressed={props.selected}
      aria-label={props.label}
      onClick={props.onClick}
    >
      {props.children}
      <span className="s-radio" aria-hidden />
    </button>
  );
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="s-alert">
      {children}
    </p>
  );
}

/** Notebook and tablet: the numbered 1–6 stepper. Finished steps can be clicked to change them. */
export function Stepper({ at, onGo }: { at: number; onGo: (index: number) => void }) {
  return (
    <ol className="s-steps s-book-steps s-hide-phone" aria-label="Захиалгын алхам">
      {DESIGN_STEPS.map((name, i) => {
        const cls = i < at ? 's-step s-done' : i === at ? 's-step s-now' : 's-step';
        const n = i < at ? <Icon name="check" size={16} /> : i + 1;
        return (
          <li key={name} className={cls} aria-current={i === at ? 'step' : undefined}>
            {i < at ? (
              <button type="button" className="s-step-n" onClick={() => onGo(i)} aria-label={`${name} засах`}>
                {n}
              </button>
            ) : (
              <span className="s-step-n">{n}</span>
            )}
            <span>{name}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Phone: back arrow, title, "n / 6" and a progress bar. */
export function PhoneBar({ at, onBack }: { at: number; onBack: (() => void) | null }) {
  return (
    <div className="s-only-phone" style={{ marginBottom: 16 }}>
      <div className="s-row">
        {onBack ? (
          <button type="button" className="s-back" onClick={onBack} aria-label="Буцах">
            <Icon name="back" size={18} />
          </button>
        ) : (
          <a href="/" className="s-back" aria-label="Нүүр хуудас">
            <Icon name="back" size={18} />
          </a>
        )}
        <span className="s-h3" style={{ flex: 1 }}>
          Цаг захиалах
        </span>
        <span className="s-count" data-testid="step-counter">
          {at + 1} / {DESIGN_STEPS.length}
        </span>
      </div>
      <div
        className="s-bar"
        style={{ marginTop: 14 }}
        role="progressbar"
        aria-label="Захиалгын явц"
        aria-valuemin={1}
        aria-valuemax={DESIGN_STEPS.length}
        aria-valuenow={at + 1}
      >
        <span style={{ width: `${((at + 1) / DESIGN_STEPS.length) * 100}%` }} />
      </div>
    </div>
  );
}

/** Phone: the earlier answers in one card with "Засах". */
export function DoneCard(props: { label: string | null; text: string; onEdit: () => void }) {
  return (
    <div className="s-card s-row s-only-phone-flex" style={{ padding: '12px 16px', marginBottom: 16 }}>
      <span className="s-tick" aria-hidden>
        <Icon name="check" size={16} />
      </span>
      <span style={{ minWidth: 0, flex: 1 }}>
        {props.label && (
          <span className="s-tiny s-mu" style={{ display: 'block' }}>
            {props.label}
          </span>
        )}
        <span className="s-b s-small">{props.text}</span>
      </span>
      <button type="button" className="s-link s-small" onClick={props.onEdit}>
        Засах
      </button>
    </div>
  );
}
