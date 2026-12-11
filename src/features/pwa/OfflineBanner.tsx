import { WifiOff } from 'lucide-react';
import { OFFLINE_TITLE } from './useOnline';

/** Shown while offline: the screen is a read-only copy of the last data. */
export function OfflineBanner({ savedAt }: { savedAt: string | null }) {
  return (
    <div
      role="status"
      data-testid="offline-banner"
      className="note-warn flex items-start gap-3 rounded-[18px] px-4 py-3 text-sm"
    >
      <WifiOff aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />
      <div>
        <p className="font-extrabold">{OFFLINE_TITLE}</p>
        <p className="text-ink-2">
          {savedAt ? `Сүүлд хадгалсан мэдээлэл (${savedAt}). ` : ''}Зөвхөн харах боломжтой, өөрчлөлт хийх боломжгүй.
        </p>
      </div>
    </div>
  );
}
