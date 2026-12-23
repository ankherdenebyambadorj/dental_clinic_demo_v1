import { Moon, Sun } from 'lucide-react';
import { setSiteTheme, useSiteTheme, type SiteTheme } from './theme';

const OPTIONS: { theme: SiteTheme; label: string; icon: typeof Sun }[] = [
  { theme: 'light', label: 'Цайвар горим', icon: Sun },
  { theme: 'dark', label: 'Харанхуй горим', icon: Moon },
];

/** Sun/moon pair in the site header (2-A and 2-C designs); the choice is remembered on this device. */
export function ThemeSwitch({ className = '' }: { className?: string }) {
  const theme = useSiteTheme();
  return (
    <div role="group" aria-label="Өнгөний горим" className={`theme-switch ${className}`} data-testid="theme-switch">
      {OPTIONS.map((o) => (
        <button
          key={o.theme}
          type="button"
          aria-label={o.label}
          title={o.label}
          aria-pressed={theme === o.theme}
          onClick={() => setSiteTheme(o.theme)}
        >
          <o.icon aria-hidden className="h-[18px] w-[18px]" strokeWidth={2} />
        </button>
      ))}
    </div>
  );
}
