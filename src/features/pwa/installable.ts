import { useEffect } from 'react';

function setHeadLink(rel: string, href: string): void {
  let link = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement('link');
    link.rel = rel;
    document.head.appendChild(link);
  }
  link.href = href;
}

function setThemeColor(color: string): void {
  let meta = document.head.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = color;
}

/**
 * Makes an area installable: links its server-built manifest and icon and, in production
 * builds, registers its service worker (offline shell). Used by /app; /doctor reuses it.
 */
export function useInstallableArea(path: '/app' | '/doctor', themeColor = '#0ea5e9'): void {
  useEffect(() => {
    setHeadLink('manifest', `${path}/manifest.webmanifest`);
    setHeadLink('apple-touch-icon', `${path}/icons/192.png`);
    setThemeColor(themeColor);
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register(`${path}/sw.js`, { scope: path }).catch(() => {
        console.warn('[pwa] service worker registration failed');
      });
    }
  }, [path, themeColor]);
}
