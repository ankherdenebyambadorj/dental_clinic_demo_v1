import { useState, type FormEvent, type ReactNode } from 'react';

/** Small building blocks of the booking screens, in the glass style. */
export function Question({ children }: { children: ReactNode }) {
  return <h2 className="text-[26px] leading-[1.18] font-extrabold sm:text-[28px]">{children}</h2>;
}

export function Choice(props: { onClick: () => void; selected?: boolean; chevron?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      aria-pressed={props.selected ?? false}
      className={`rise flex min-h-[62px] w-full items-center gap-[13px] rounded-[20px] border border-white/90 px-3.5 py-2.5 text-left transition active:scale-[0.97] ${
        props.selected ? 'bg-white/90 shadow-[0_0_0_2px_var(--color-ink)]' : 'bg-white/52 hover:bg-white/88'
      }`}
    >
      {props.children}
      {props.chevron !== false && (
        <span aria-hidden className="ml-auto text-[22px]">
          ›
        </span>
      )}
    </button>
  );
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="note-bad text-sm">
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
      className="btn w-full min-h-[54px] rounded-[27px] text-[17px]"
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
      <label className="muted flex flex-col gap-2 text-sm">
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
          className="h-[58px] rounded-[18px] border-2 border-accent bg-white/86 px-4 text-xl font-extrabold text-ink outline-none"
        />
      </label>
      {error && (
        <p id="field-error" className="text-sm font-bold text-bad-fg">
          {error}
        </p>
      )}
      <PrimaryButton type="submit">Үргэлжлүүлэх</PrimaryButton>
    </form>
  );
}
