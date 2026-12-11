import { useEffect, type ReactNode } from 'react';

/** Frosted-glass building blocks shared by every staff screen. */
export function Card(props: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <section
      data-testid={props.testId}
      className={`tilt rounded-3xl border border-white/30 bg-white/15 p-5 text-white shadow-xl backdrop-blur-xl ${props.className ?? ''}`}
    >
      {(props.title || props.actions) && (
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {props.title && <h2 className="text-lg font-semibold">{props.title}</h2>}
          {props.actions && <div className="flex flex-wrap gap-2">{props.actions}</div>}
        </header>
      )}
      {props.children}
    </section>
  );
}

type ButtonProps = {
  onClick?: () => void;
  children: ReactNode;
  variant?: 'primary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  disabled?: boolean;
  type?: 'button' | 'submit';
  title?: string;
  className?: string;
};

export function Button({ variant = 'primary', size = 'md', type = 'button', ...p }: ButtonProps) {
  const look = {
    primary: 'bg-white text-slate-800 hover:bg-white/90',
    ghost: 'border border-white/50 text-white hover:bg-white/10',
    danger: 'bg-rose-500 text-white hover:bg-rose-600',
  }[variant];
  const pad = size === 'sm' ? 'px-3 py-1.5 text-sm' : 'px-4 py-2';
  return (
    <button
      type={type}
      onClick={p.onClick}
      disabled={p.disabled}
      title={p.title}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl font-medium shadow transition disabled:cursor-not-allowed disabled:opacity-50 ${look} ${pad} ${p.className ?? ''}`}
    >
      {p.children}
    </button>
  );
}

const inputLook =
  'w-full rounded-2xl border border-white/40 bg-white/20 px-3 py-2 text-white placeholder-white/60 outline-none focus:border-white focus:bg-white/25';

export function Field(props: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-white/90">{props.label}</span>
      {props.children}
      {props.hint && <span className="text-xs text-white/70">{props.hint}</span>}
    </label>
  );
}

export function TextInput(props: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  inputMode?: 'numeric' | 'text' | 'tel' | 'url';
  maxLength?: number;
  ariaLabel?: string;
}) {
  return (
    <input
      className={inputLook}
      value={props.value}
      type={props.type ?? 'text'}
      inputMode={props.inputMode}
      maxLength={props.maxLength}
      placeholder={props.placeholder}
      aria-label={props.ariaLabel}
      onChange={(e) => props.onChange(e.target.value)}
    />
  );
}

export function Select(props: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  ariaLabel?: string;
}) {
  return (
    <select
      className={`${inputLook} [&>option]:text-slate-800`}
      value={props.value}
      aria-label={props.ariaLabel}
      onChange={(e) => props.onChange(e.target.value)}
    >
      {props.options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Dialog(props: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && props.onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [props]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={props.title}
        className={`max-h-[90dvh] w-full overflow-y-auto rounded-3xl border border-white/30 bg-cyan-800/80 p-6 text-white shadow-2xl backdrop-blur-xl ${props.wide ? 'max-w-3xl' : 'max-w-md'}`}
      >
        <header className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-lg font-semibold">{props.title}</h2>
          <button
            type="button"
            aria-label="Хаах"
            className="text-2xl leading-none text-white/80"
            onClick={props.onClose}
          >
            ×
          </button>
        </header>
        {props.children}
      </div>
    </div>
  );
}

export function Tabs<T extends string>(props: {
  tabs: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={props.label} className="flex flex-wrap gap-2">
      {props.tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === props.value}
          onClick={() => props.onChange(t.id)}
          className={`rounded-2xl px-4 py-1.5 text-sm font-medium transition ${
            t.id === props.value ? 'bg-white text-slate-800 shadow' : 'bg-white/15 text-white hover:bg-white/25'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Chip(props: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={props.active}
      disabled={props.disabled}
      title={props.title}
      onClick={props.onClick}
      className={`rounded-full px-3 py-1 text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${
        props.active ? 'bg-white text-slate-800' : 'bg-white/15 text-white hover:bg-white/25'
      }`}
    >
      {props.children}
    </button>
  );
}

export function Switch(props: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      <span>{props.label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={props.checked}
        aria-label={props.label}
        disabled={props.disabled}
        onClick={() => props.onChange(!props.checked)}
        className={`relative h-7 w-12 rounded-full transition disabled:opacity-50 ${props.checked ? 'bg-emerald-400' : 'bg-white/30'}`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${props.checked ? 'left-6' : 'left-1'}`}
        />
      </button>
    </label>
  );
}

export function CountBadge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="ml-auto min-w-5 rounded-full bg-rose-500 px-1.5 text-center text-xs font-semibold text-white">
      {n > 99 ? '99+' : n}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-4 text-center text-sm text-white/75">{children}</p>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-2xl bg-rose-500/30 px-3 py-2 text-sm text-white">
      {children}
    </p>
  );
}

export function Avatar({ url, name, size = 40 }: { url: string | null; name: string; size?: number }) {
  const style = { width: size, height: size };
  if (url) return <img src={url} alt="" style={style} className="rounded-full bg-white/70 object-cover" />;
  return (
    <span style={style} className="flex items-center justify-center rounded-full bg-white/25 font-semibold">
      {name.trim().slice(0, 1) || '•'}
    </span>
  );
}
