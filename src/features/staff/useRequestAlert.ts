import { useEffect, useRef } from 'react';

/** A short two-tone chime made in the browser: no sound file to load. */
function chime(): void {
  try {
    const audio = new AudioContext();
    [880, 1175].forEach((hz, i) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, audio.currentTime + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.2, audio.currentTime + i * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + i * 0.18 + 0.16);
      osc.connect(gain).connect(audio.destination);
      osc.start(audio.currentTime + i * 0.18);
      osc.stop(audio.currentTime + i * 0.18 + 0.17);
    });
    setTimeout(() => void audio.close(), 600);
  } catch {
    // The browser may block sound until the first click; the count still shows.
  }
}

/**
 * New ⚠️ online bookings (repeated no-shows): the browser tab title shows the count, and a chime plays when the count
 * goes up (not on the first load). The chime can be switched off in Тохиргоо.
 */
export function useRequestAlert(count: number | undefined, title: string, sound: boolean): void {
  const previous = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (count === undefined) return;
    if (sound && previous.current !== undefined && count > previous.current) chime();
    previous.current = count;
  }, [count, sound]);
  useEffect(() => {
    document.title = count ? `(${count}) ${title}` : title;
  }, [count, title]);
}
