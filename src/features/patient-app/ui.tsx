import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../site/Icons';
import { useDismiss } from '../../lib/useDismiss';

/** Building blocks of the patient pages, in the website's Canva style (site.css, s- classes). */
export function Card({
  children,
  className = '',
  testId,
}: {
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <section data-testid={testId} className={`s-card s-pad ${className}`}>
      {children}
    </section>
  );
}

export function Button(props: {
  onClick?: () => void;
  children: ReactNode;
  variant?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}) {
  const style = { primary: 's-btn', ghost: 's-btn2', danger: 's-btn-badl' }[props.variant ?? 'primary'];
  return (
    <button
      type={props.type ?? 'button'}
      onClick={props.onClick}
      disabled={props.disabled}
      className={`${style} ${props.className ?? ''}`}
    >
      {props.children}
    </button>
  );
}

export function Switch(props: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="s-switch-row">
      <span className="s-small">{props.label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={props.checked}
        aria-label={props.label}
        disabled={props.disabled}
        onClick={() => props.onChange(!props.checked)}
        className="s-switch"
      >
        <span />
      </button>
    </label>
  );
}

export function Segments<T extends string>(props: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="tablist" className="s-segments">
      {props.options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={props.value === o.value}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A dialog: a bottom sheet on phones, a centred card on wider screens (design pages 14 and 43). */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useDismiss(true, onClose);
  // Portal: a fixed layer inside a card would be trapped in that card.
  return createPortal(
    <div className="st-layer">
      <div className="s-scrim" onClick={onClose}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
          className="s-sheet"
        >
          <div className="s-between" style={{ alignItems: 'center', marginBottom: 12 }}>
            <h2 className="s-h3">{title}</h2>
            <button type="button" aria-label="Хаах" onClick={onClose} className="s-back">
              <Icon name="close" size={18} />
            </button>
          </div>
          {children}
        </div>
      </div>
    </div>,
    document.querySelector('.st') ?? document.body,
  );
}

export function ErrorText({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="s-alert">
      {text}
    </p>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <p className="s-mu" style={{ padding: '16px 0', textAlign: 'center' }}>
      {text}
    </p>
  );
}
