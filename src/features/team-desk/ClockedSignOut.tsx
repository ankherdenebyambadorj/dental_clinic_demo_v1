import { useCallback, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { TeamClient } from './client';
import { clockOutBeforeSignOut } from './clockSession';

/**
 * Sign-out that first records «Явлаа» at the clinic. When that fails (no location, away from the clinic),
 * the reason is shown and the person chooses to stay or sign out; the open shift then closes at closing time.
 */
export function useClockedSignOut(client: TeamClient | null, signOut: () => void) {
  const [reason, setReason] = useState<string | null>(null);
  const busy = useRef(false);

  /** Stable while `client` and `signOut` are. */
  const start = useCallback(async () => {
    if (busy.current) return;
    if (!client) return signOut();
    busy.current = true;
    const why = await clockOutBeforeSignOut(client);
    busy.current = false;
    if (why) setReason(why);
    else signOut();
  }, [client, signOut]);

  const dialog: ReactNode = reason
    ? createPortal(
        <div className="glass-scrim fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Явсан цаг бүртгэгдсэнгүй"
            className="glass-dialog rise w-full max-w-[460px] p-6"
            data-testid="sign-out-clock"
          >
            <h2 className="mb-3 text-xl font-extrabold">Явсан цаг бүртгэгдсэнгүй</h2>
            <p className="note-bad mb-3 text-sm">{reason}</p>
            <p className="muted mb-4 text-sm">
              Одоо гарвал таны ээлж эмнэлгийн хаах цагт автоматаар хаагдаж, «автоматаар хаасан» гэж тэмдэглэгдэнэ.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn2" onClick={() => setReason(null)}>
                Үлдэх
              </button>
              <button type="button" className="btn" onClick={signOut}>
                Гарах
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )
    : null;

  return { start, dialog };
}
