import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Building blocks shared by every staff screen, styled after the 2-A dashboard design (docs/design/v2/). */
export function Card(props: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <section data-testid={props.testId} className={`tilt glass-card rise ${props.className ?? ''}`}>
      {(props.title || props.actions) && (
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {props.title && <h2 className="text-base leading-snug font-extrabold">{props.title}</h2>}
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
  const look = { primary: 'btn', ghost: 'btn2', danger: 'btn-bad' }[variant];
  const pad = size === 'sm' ? 'btn-sm' : '';
  return (
    <button
      type={type}
      onClick={p.onClick}
      disabled={p.disabled}
      title={p.title}
      className={`${look} ${pad} ${p.className ?? ''}`}
    >
      {p.children}
    </button>
  );
}

const inputLook = 'field';

export function Field(props: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="muted">{props.label}</span>
      {props.children}
      {props.hint && <span className="muted text-xs">{props.hint}</span>}
    </label>
  );
}

export function TextInput(props: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  inputMode?: 'numeric' | 'decimal' | 'text' | 'tel' | 'url';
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
      className={inputLook}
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

export function Dialog(props: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  eyebrow?: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && props.onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [props]);
  // Portal: a fixed layer inside a glass card (backdrop-filter) would be trapped in that card.
  return createPortal(
    <div
      className="glass-scrim fixed inset-0 z-50 flex items-center justify-center p-4"
      role="presentation"
      // A press on the dimmed area around the dialog closes it, like Esc.
      onPointerDown={(e) => e.target === e.currentTarget && props.onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={props.title}
        className={`glass-dialog rise max-h-[90dvh] w-full overflow-y-auto p-6 ${props.wide ? 'max-w-3xl' : 'max-w-[460px]'}`}
      >
        <header className="mb-4 flex items-start justify-between gap-4">
          <div>
            {props.eyebrow && <span className="pill pill-info mb-2 text-accent-2">{props.eyebrow}</span>}
            <h2 className="text-xl font-extrabold">{props.title}</h2>
          </div>
          <button type="button" aria-label="Хаах" className="btn2 btn-sm min-w-11 text-xl" onClick={props.onClose}>
            ×
          </button>
        </header>
        {props.children}
      </div>
    </div>,
    document.body,
  );
}

export function Tabs<T extends string>(props: {
  tabs: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={props.label} className="inline-flex max-w-full gap-2 overflow-x-auto p-0.5">
      {props.tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === props.value}
          onClick={() => props.onChange(t.id)}
          className={`min-h-10 shrink-0 rounded-[20px] border px-4 text-[13.5px] font-bold whitespace-nowrap transition-colors ${
            t.id === props.value ? 'border-ink bg-ink text-white' : 'border-ink/10 bg-white text-ink hover:bg-[#f1f6fe]'
          }`}
        >
          {t.label}
          {t.count ? (
            <span className="ml-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-warn-strong px-1.5 align-middle text-[10.5px] font-extrabold text-white">
              {t.count > 99 ? '99+' : t.count}
            </span>
          ) : null}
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
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      aria-label={props.ariaLabel}
      aria-pressed={props.active}
      disabled={props.disabled}
      title={props.title}
      onClick={props.onClick}
      className={`min-h-11 rounded-full text-[12.5px] font-extrabold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${props.className ?? 'px-3.5'} ${
        props.active ? 'bg-ink text-white' : 'border border-ink/10 bg-white text-ink hover:bg-[#f1f6fe]'
      }`}
    >
      {props.children}
    </button>
  );
}

export function Switch(props: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      <span className="font-bold">{props.label}</span>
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

export function CountBadge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="ml-auto inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#dc2626] px-1.5 text-[10.5px] font-extrabold text-white">
      {n > 99 ? '99+' : n}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="muted py-4 text-center text-sm">{children}</p>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="note-bad text-sm">
      {children}
    </p>
  );
}

/** "Демо Эмч Болд" -> "ДЭ"; an e-mail address -> its first letter. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '•';
  if (words.length === 1 || name.includes('@')) return words[0].slice(0, 1).toUpperCase();
  return (words[0].slice(0, 1) + words[1].slice(0, 1)).toUpperCase();
}

export function Avatar({ url, name, size = 40 }: { url: string | null; name: string; size?: number }) {
  const style = { width: size, height: size };
  if (url) return <img src={url} alt="" style={style} className="shrink-0 rounded-full bg-mist object-cover" />;
  return (
    <span
      style={style}
      className="flex shrink-0 items-center justify-center rounded-full bg-[#d6e7fd] font-extrabold text-accent-2"
    >
      {initials(name)}
    </span>
  );
}
