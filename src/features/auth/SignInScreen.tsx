import { useState, type ReactNode } from 'react';
import type { Clinic } from '../clinic/useClinic';
import { MapPin, ShieldCheck, UserRound } from 'lucide-react';
import { ClinicLogo, GlassButton } from '../shell/Glass';
import type { AuthClient } from './authClient';
import { isInFrame } from './frame';

function GoogleIcon() {
  return (
    <svg aria-hidden width="20" height="20" viewBox="0 0 48 48">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 38.2 44 33 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}

const POINTS = [
  { icon: UserRound, title: 'Эрх тус бүрийн цэс', text: 'Админ, ресепшн, эмч' },
  { icon: MapPin, title: 'Ирц автоматаар', text: 'Эмнэлэг дээр нэвтрэхэд ирсэн цаг бүртгэгдэнэ' },
  { icon: ShieldCheck, title: 'Бүх үйлдэл аудитад', text: 'Хэн, хэзээ, юу хийснийг харна' },
];

/**
 * Canva dashboard page 1: "Ажилтны самбар" on the left, the sign-in card on the right (stacked on phones).
 * Sign-in is Google only, so the design's e-mail and password fields are one Google button.
 */
export function SignInScreen({ clinic, auth, extra }: { clinic: Clinic; auth: AuthClient; extra?: ReactNode }) {
  const [error, setError] = useState<string | null>(null);

  const signIn = () => {
    if (isInFrame()) {
      // Google sign-in does not work inside a frame: continue in a new tab.
      window.open(window.location.href, '_blank', 'noopener');
      return;
    }
    auth.signInWithGoogle().catch(() => setError('Нэвтрэхэд алдаа гарлаа. Дахин оролдоно уу.'));
  };

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-[1040px] content-center items-center gap-5 px-4 py-8 md:grid-cols-2 md:gap-16 md:px-8">
      <section className="glass flex flex-col gap-4 rounded-[28px] p-6 md:p-9">
        <span className="flex items-center gap-3">
          <ClinicLogo clinic={clinic} size={40} />
          <span className="text-[15px] font-extrabold" data-testid="clinic-name">
            {clinic.name}
          </span>
        </span>
        <h1 className="text-[28px] leading-tight font-extrabold tracking-tight md:text-[36px]">Ажилтны самбар</h1>
        <p className="muted text-sm">
          Админ, ресепшн, эмч тус бүр өөрийн эрхээр нэвтэрч, зөвхөн өөрт хэрэгтэй хэсгээ харна.
        </p>
        <ul className="hidden flex-col gap-4 pt-3 md:flex">
          {POINTS.map((p) => (
            <li key={p.title} className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-white text-accent shadow-sm">
                <p.icon aria-hidden className="h-[18px] w-[18px]" />
              </span>
              <span>
                <span className="block text-sm font-extrabold">{p.title}</span>
                <span className="muted block text-xs">{p.text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="glass flex flex-col gap-4 rounded-[28px] p-6 md:p-8">
        <div>
          <h2 className="text-[24px] font-extrabold">Нэвтрэх</h2>
          <p className="muted text-sm">Ажлын Google бүртгэлээрээ нэвтэрнэ үү.</p>
        </div>
        <GlassButton onClick={signIn}>
          <GoogleIcon />
          Google-ээр нэвтрэх
        </GlassButton>
        {error && (
          <p role="alert" className="note-bad text-center text-sm">
            {error}
          </p>
        )}
        <p className="flex items-start gap-2 rounded-[16px] bg-[#e7f8ee] p-3 text-xs font-bold text-[#15803d]">
          <MapPin aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          Эмнэлэг дээр нэвтэрвэл ирсэн цаг автоматаар бүртгэгдэнэ. Байршил хадгалахгүй.
        </p>
        {extra}
      </section>
    </main>
  );
}
