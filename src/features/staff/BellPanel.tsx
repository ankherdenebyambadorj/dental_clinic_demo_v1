import { Bell } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { dateTime } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { readSeen, saveSeen } from './bellSeen';
import { useStaff, type SectionId } from './context';

export interface BellItem {
  key: string;
  kind: string;
  title: string;
  text: string;
  at: string;
  go: { section: SectionId; tab?: string };
}

/** Canva top right: the bell lists what is waiting for me; the red dot means something not seen yet. */
export function BellButton() {
  const { me, token, go } = useStaff();
  const list = useApi<{ items: BellItem[] }>('/notifications', token);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => readSeen(me.id));
  const box = useRef<HTMLDivElement>(null);
  const items = list.data?.items ?? [];
  const fresh = items.filter((i) => !seen.has(i.key)).length;

  const markSeen = (keys: string[]) => {
    const next = new Set([...seen, ...keys]);
    setSeen(next);
    saveSeen(me.id, next);
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', close);
    document.addEventListener('pointerdown', close);
    return () => {
      document.removeEventListener('keydown', close);
      document.removeEventListener('pointerdown', close);
    };
  }, [open]);

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        className="glass relative flex h-10 w-10 items-center justify-center rounded-full md:h-11 md:w-11"
        aria-label={fresh > 0 ? `Мэдэгдэл, ${fresh} шинэ` : 'Мэдэгдэл'}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="bell"
        onClick={() => {
          // Opening shows the newest list even if a live update is still on its way.
          if (!open) list.reload();
          setOpen(!open);
        }}
      >
        <Bell aria-hidden className="h-[18px] w-[18px]" />
        {fresh > 0 && (
          <span data-testid="bell-dot" className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-[#dc2626]" />
        )}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Мэдэгдлүүд"
          data-testid="bell-panel"
          className="glass fixed inset-x-3 top-[64px] z-50 flex max-h-[70vh] flex-col overflow-hidden rounded-3xl bg-paper shadow-xl md:absolute md:inset-x-auto md:top-[52px] md:right-0 md:w-[380px]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-tint-2 px-4 py-3">
            <b>Мэдэгдлүүд</b>
            <button
              type="button"
              className="btn btn-sm"
              disabled={fresh === 0}
              onClick={() => markSeen(items.map((i) => i.key))}
            >
              Бүгдийг харсан
            </button>
          </div>
          {list.error && <p className="note-bad m-3 text-sm">{list.error}</p>}
          {list.data && items.length === 0 && <p className="muted p-4 text-sm">Шинэ зүйл алга.</p>}
          <ul className="flex flex-col overflow-y-auto p-2">
            {items.map((i) => {
              const isNew = !seen.has(i.key);
              return (
                <li key={i.key}>
                  <button
                    type="button"
                    data-testid="bell-item"
                    data-new={isNew ? '1' : undefined}
                    className="flex w-full min-w-0 items-start gap-2 rounded-2xl p-3 text-left hover:bg-tint"
                    onClick={() => {
                      markSeen([i.key]);
                      setOpen(false);
                      go(i.go.section, i.go.tab);
                    }}
                  >
                    <span
                      aria-hidden
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${isNew ? 'bg-[#dc2626]' : 'bg-transparent'}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className={`block ${isNew ? 'font-extrabold' : 'font-semibold'}`}>{i.title}</span>
                      {i.text && <span className="muted block text-sm break-words">{i.text}</span>}
                      <span className="muted block text-xs">{dateTime(i.at)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
