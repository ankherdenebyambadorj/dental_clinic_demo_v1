import type { ReactNode } from 'react';
import type { Clinic } from '../clinic/useClinic';

/** Full-screen gradient background with one centred frosted-glass card. */
export function GlassPage({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh flex items-center justify-center p-6 bg-gradient-to-br from-sky-500 via-cyan-500 to-teal-400">
      <div className="pointer-events-none fixed -top-24 -left-24 h-80 w-80 rounded-full bg-white/25 blur-3xl" />
      <div className="pointer-events-none fixed -bottom-24 -right-16 h-96 w-96 rounded-full bg-indigo-400/30 blur-3xl" />
      <section className="relative w-full max-w-sm rounded-3xl border border-white/30 bg-white/15 p-8 text-white shadow-2xl backdrop-blur-xl">
        {children}
      </section>
    </main>
  );
}

/** With `linkToSite`, the clinic name links to the clinic website when one is set. */
export function ClinicHeader({ clinic, linkToSite = false }: { clinic: Clinic; linkToSite?: boolean }) {
  return (
    <header className="flex flex-col items-center gap-3 text-center">
      {clinic.logoUrl ? (
        <img src={clinic.logoUrl} alt="" className="h-16 w-16 rounded-2xl bg-white/80 object-contain p-1" />
      ) : (
        <div aria-hidden className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/25 text-3xl">
          🦷
        </div>
      )}
      <h1 className="text-2xl font-semibold tracking-tight" data-testid="clinic-name">
        {linkToSite && clinic.siteUrl ? (
          <a href={clinic.siteUrl} className="hover:underline">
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
    <p className="text-center text-sm text-white/90">
      Ресепшн:{' '}
      <a className="font-medium underline" href={`tel:${clinic.phone}`}>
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
}) {
  const style =
    props.variant === 'ghost'
      ? 'bg-transparent border border-white/50 text-white hover:bg-white/10'
      : 'bg-white text-slate-800 hover:bg-white/90';
  return (
    <button
      type={props.type ?? 'button'}
      onClick={props.onClick}
      className={`flex w-full items-center justify-center gap-3 rounded-2xl px-5 py-3 font-medium shadow-lg transition ${style}`}
    >
      {props.children}
    </button>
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
        <p className="text-center" role="alert">
          {message}
        </p>
        <GlassButton onClick={onRetry}>Дахин оролдох</GlassButton>
        <p className="text-center text-xs text-white/70">Алдааны код: {code}</p>
      </div>
    </GlassPage>
  );
}
