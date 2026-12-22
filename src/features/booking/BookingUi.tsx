import { useState, type FormEvent, type ReactNode } from 'react';

/** Small building blocks of the booking screens, in the website style (site.css). */
export function Question({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-[26px] leading-[1.18] font-extrabold tracking-tight text-[var(--gi-ink)] sm:text-[30px]">
      {children}
    </h2>
  );
}

export function Choice(props: { onClick: () => void; selected?: boolean; chevron?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={props.onClick} aria-pressed={props.selected ?? false} className="gi-choice">
      {props.children}
      {props.chevron !== false && (
        <svg className="gi-i ml-auto text-[var(--gi-accent-text)]" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 6l6 6-6 6" />
        </svg>
      )}
    </button>
  );
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="gi-alert">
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
    <button type={props.type ?? 'button'} onClick={props.onClick} disabled={props.disabled} className="gi-btn w-full">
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
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Question>{props.question}</Question>
      <label className="gi-mu flex flex-col gap-2 text-[15px] font-bold">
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
          className="gi-input"
        />
      </label>
      {error && (
        <p id="field-error" className="text-sm font-bold text-[var(--gi-alert-text)]">
          {error}
        </p>
      )}
      <PrimaryButton type="submit">Үргэлжлүүлэх</PrimaryButton>
    </form>
  );
}
