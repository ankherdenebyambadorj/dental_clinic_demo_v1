import { useState, type FormEvent, type ReactNode } from 'react';

/** Small building blocks of the booking screens, in the glass style. */
export function Question({ children }: { children: ReactNode }) {
  return <h2 className="text-lg font-semibold">{children}</h2>;
}

export function Choice(props: { onClick: () => void; selected?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      aria-pressed={props.selected ?? false}
      className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition ${
        props.selected ? 'border-white bg-white/35' : 'border-white/30 bg-white/15 hover:bg-white/25'
      }`}
    >
      {props.children}
    </button>
  );
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-2xl bg-rose-500/80 px-4 py-3 text-sm">
      {children}
    </p>
  );
}

export function PrimaryButton(props: {
  children: ReactNode;
  type?: 'button' | 'submit';
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type={props.type ?? 'button'}
      onClick={props.onClick}
      disabled={props.disabled}
      className="w-full rounded-2xl bg-white px-5 py-3 font-medium text-slate-800 shadow-lg transition hover:bg-white/90 disabled:opacity-60"
    >
      {props.children}
    </button>
  );
}

/** One text field with its error under it. The error shows after the first try. */
export function FieldStep(props: {
  question: string;
  label: string;
  initial: string;
  inputMode?: 'text' | 'numeric';
  autoComplete: string;
  validate: (value: string) => string | null;
  onDone: (value: string) => void;
}) {
  const [value, setValue] = useState(props.initial);
  const [tried, setTried] = useState(false);
  const error = tried ? props.validate(value) : null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (props.validate(value) === null) props.onDone(value.trim());
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Question>{props.question}</Question>
      <label className="flex flex-col gap-2 text-sm">
        {props.label}
        <input
          autoFocus
          value={value}
          inputMode={props.inputMode}
          autoComplete={props.autoComplete}
          maxLength={props.inputMode === 'numeric' ? 8 : 120}
          aria-invalid={error !== null}
          aria-describedby={error ? 'field-error' : undefined}
          onChange={(e) => setValue(props.inputMode === 'numeric' ? e.target.value.replace(/\D/g, '') : e.target.value)}
          className="rounded-2xl border border-white/40 bg-white/90 px-4 py-3 text-base text-slate-800 outline-none focus:ring-2 focus:ring-white"
        />
      </label>
      {error && (
        <p id="field-error" className="text-sm font-medium text-rose-100">
          {error}
        </p>
      )}
      <PrimaryButton type="submit">Үргэлжлүүлэх</PrimaryButton>
    </form>
  );
}
