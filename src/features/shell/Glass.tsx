import type { ReactNode } from 'react';
import type { Clinic } from '../clinic/useClinic';

/** One centred frosted-glass card over the video background (sign-in, pending link, errors, loading). */
export function GlassPage({ children, corner }: { children: ReactNode; corner?: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-5 text-ink">
      {corner && <div className="fixed top-4 right-4 z-10">{corner}</div>}
      <section className="glass-solo rise relative w-full max-w-sm p-7 sm:p-8">{children}</section>
    </main>
  );
}

/** The design's tooth mark, shown when the clinic has no logo. */
export function ToothMark({ size = 23 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 5.5c1.6-1.2 3.2-1.8 4.6-1.5 2.2.5 3.4 2.4 3.2 4.8-.2 2-1.1 3.2-1.5 5.2-.4 2.2-.8 6-2.4 6-1.7 0-1.4-4.6-3.9-4.6S9.8 20 8.1 20c-1.6 0-2-3.8-2.4-6-.4-2-1.3-3.2-1.5-5.2-.2-2.4 1-4.3 3.2-4.8 1.4-.3 3 .3 4.6 1.5z" />
    </svg>
  );
}

/** Clinic logo from settings, or the blue tooth tile of the 2-A design. */
export function ClinicLogo({ clinic, size = 44 }: { clinic: Clinic; size?: number }) {
  const style = { width: size, height: size, borderRadius: Math.round(size * 0.3) };
  if (clinic.logoUrl)
    return <img src={clinic.logoUrl} alt="" style={style} className="shrink-0 bg-white object-contain p-0.5" />;
  return (
    <span aria-hidden style={style} className="flex shrink-0 items-center justify-center bg-accent text-white">
      <ToothMark size={Math.round(size * 0.52)} />
    </span>
  );
}

/** With `linkToSite`, the clinic name links to the clinic website when one is set. */
export function ClinicHeader({ clinic, linkToSite = false }: { clinic: Clinic; linkToSite?: boolean }) {
  return (
    <header className="flex flex-col items-center gap-3 text-center">
      <ClinicLogo clinic={clinic} size={64} />
      <h1 className="text-2xl leading-tight font-extrabold tracking-tight" data-testid="clinic-name">
        {linkToSite && clinic.siteUrl ? (
          <a href={clinic.siteUrl} className="text-ink underline-offset-4 hover:underline">
            {clinic.name}
          </a>
        ) : (
          clinic.name
        )}
      </h1>
    </header>
  );
}

/** Reception phone line; hidden when the clinic has no phone. */
export function ClinicPhone({ clinic }: { clinic: Clinic }) {
  if (!clinic.phone) return null;
  return (
    <p className="muted text-center text-sm">
      Ресепшн:{' '}
      <a className="font-extrabold text-ink underline" href={`tel:${clinic.phone}`}>
        {clinic.phone}
      </a>
    </p>
  );
}

export function GlassButton(props: {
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
      className={`${props.variant === 'ghost' ? 'btn2' : 'btn'} btn-lg w-full`}
    >
      {props.children}
    </button>
  );
}

/** Never an empty card while the session loads. */
export function LoadingCard({ text = 'Ачаалж байна…' }: { text?: string }) {
  return (
    <GlassPage>
      <div className="flex flex-col items-center gap-4 py-4" role="status" aria-live="polite">
        <span className="spinner" aria-hidden />
        <p className="text-base font-bold">{text}</p>
      </div>
    </GlassPage>
  );
}

/** Shown when the session could not load: the server's Mongolian message, a retry button and a short code. */
export function SessionErrorCard({
  clinic,
  message,
  code,
  onRetry,
}: {
  clinic: Clinic;
  message: string;
  code: string;
  onRetry: () => void;
}) {
  return (
    <GlassPage>
      <div className="flex flex-col gap-6">
        <ClinicHeader clinic={clinic} />
        <p className="note-bad text-center text-sm" role="alert">
          {message}
        </p>
        <GlassButton onClick={onRetry}>Дахин оролдох</GlassButton>
        <p className="muted text-center text-xs">Алдааны код: {code}</p>
      </div>
    </GlassPage>
  );
}
