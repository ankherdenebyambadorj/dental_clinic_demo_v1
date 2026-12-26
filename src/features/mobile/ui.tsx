import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useDismiss } from '../../lib/useDismiss';

/** Building blocks for the phone apps, styled after the 2-A phone screens (docs/design/v2/). */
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
    <section data-testid={testId} className={`glass-card rise rounded-[24px] px-4 py-3.5 ${className}`}>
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
  const style = { primary: 'btn btn-lg', ghost: 'btn2', danger: 'btn-bad' }[props.variant ?? 'primary'];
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
    <label className="flex items-center justify-between gap-4 py-2">
      <span className="text-sm font-extrabold">{props.label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={props.checked}
        aria-label={props.label}
        disabled={props.disabled}
        onClick={() => props.onChange(!props.checked)}
        className={`relative h-[34px] w-[62px] shrink-0 rounded-full transition-colors disabled:opacity-50 ${props.checked ? 'bg-accent' : 'bg-ink/25'}`}
      >
        <span
          className={`absolute top-[3px] h-7 w-7 rounded-full bg-white shadow-md transition-[left] ${props.checked ? 'left-[31px]' : 'left-[3px]'}`}
        />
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
    <div role="tablist" className="glass flex rounded-[26px] p-1">
      {props.options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={props.value === o.value}
          onClick={() => props.onChange(o.value)}
          className={`min-h-10 flex-1 rounded-[20px] px-3 text-[13.5px] font-bold transition-colors ${props.value === o.value ? 'bg-ink text-white' : 'text-ink hover:bg-tint'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Bottom sheet over a dimmed screen. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useDismiss(true, onClose);
  // Portal: a fixed layer inside a glass card (backdrop-filter) would be trapped in that card.
  return createPortal(
    <div className="glass-scrim fixed inset-0 z-40 flex items-end justify-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="sheet-up max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-paper px-[18px] pt-5 pb-[max(26px,env(safe-area-inset-bottom))] text-ink shadow-[0_-20px_50px_-20px_rgb(17_45_78/0.6)]"
      >
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 className="text-[19px] font-extrabold">{title}</h2>
          <button type="button" aria-label="Хаах" onClick={onClose} className="btn2 min-w-11 px-0">
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function ErrorText({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="note-bad text-sm">
      {text}
    </p>
  );
}

export function Empty({ text }: { text: string }) {
  return <p className="muted py-4 text-center">{text}</p>;
}
