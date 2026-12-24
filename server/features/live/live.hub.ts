/**
 * Live updates for the staff screens. After any successful change through the API the hub tells
 * every open staff screen which area changed; the screens then fetch their data again. Events carry
 * only an area name and a time, never patient or money data. One server process per clinic.
 */
export interface LiveEvent {
  /** The first part of the changed API path: "appointments", "visits", "team", … */
  area: string;
  at: string;
}

type Listener = (event: LiveEvent) => void;

export class LiveHub {
  private readonly listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  publish(area: string, at = new Date()): void {
    const event = { area, at: at.toISOString() };
    for (const listener of this.listeners) listener(event);
  }

  get size(): number {
    return this.listeners.size;
  }
}

/** "/api/appointments/123/arrive" → "appointments"; "/api/me/profile" → "me". */
export function areaOf(path: string): string {
  const parts = path.split('?')[0]?.split('/').filter(Boolean) ?? [];
  const rest = parts[0] === 'api' ? parts.slice(1) : parts;
  return rest[0] ?? 'unknown';
}
