import { X } from 'lucide-react';
import type { ReactNode } from 'react';

/** Frosted-glass building blocks, matching the sign-in card. */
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
    <section
      data-testid={testId}
      className={`rounded-3xl border border-white/30 bg-white/15 p-5 text-white shadow-xl backdrop-blur-xl ${className}`}
    >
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
  const style = {
    primary: 'bg-white text-slate-800 hover:bg-white/90',
    ghost: 'border border-white/50 bg-transparent text-white hover:bg-white/10',
    danger: 'bg-rose-500/90 text-white hover:bg-rose-500',
  }[props.variant ?? 'primary'];
  return (
    <button
      type={props.type ?? 'button'}
      onClick={props.onClick}
      disabled={props.disabled}
      className={`flex items-center justify-center gap-2 rounded-2xl px-4 py-3 font-medium shadow-lg transition disabled:cursor-not-allowed disabled:opacity-50 ${style} ${props.className ?? ''}`}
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
      <span>{props.label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={props.checked}
        aria-label={props.label}
        disabled={props.disabled}
        onClick={() => props.onChange(!props.checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-50 ${props.checked ? 'bg-emerald-400' : 'bg-white/30'}`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${props.checked ? 'left-6' : 'left-1'}`}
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
    <div role="tablist" className="flex rounded-2xl bg-white/15 p-1 backdrop-blur-xl">
      {props.options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={props.value === o.value}
          onClick={() => props.onChange(o.value)}
          className={`flex-1 rounded-xl px-3 py-2 text-sm font-medium transition ${props.value === o.value ? 'bg-white text-slate-800 shadow' : 'text-white'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Bottom sheet over a dimmed screen. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/50" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-white/30 bg-sky-700/80 p-6 text-white shadow-2xl backdrop-blur-2xl"
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" aria-label="Хаах" onClick={onClose} className="rounded-full p-1 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ErrorText({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="rounded-2xl bg-rose-500/30 px-4 py-2 text-sm">
      {text}
    </p>
  );
}

export function Empty({ text }: { text: string }) {
  return <p className="py-4 text-center text-white/80">{text}</p>;
}
