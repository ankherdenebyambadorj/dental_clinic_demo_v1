/**
 * The last data an area showed, kept on this device for the read-only offline view.
 * Holds JSON data only: files and X-rays are never stored. The user can switch it off.
 */
export interface Snapshot<T> {
  savedAt: string;
  owner: string;
  value: T;
}

export interface SnapshotStore<T> {
  isEnabled(): boolean;
  setEnabled(on: boolean): void;
  save(owner: string, value: T, now?: Date): void;
  load(): Snapshot<T> | null;
  clear(): void;
}

type KeyValue = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function safeStorage(): KeyValue | null {
  try {
    return window.localStorage;
  } catch {
    return null; // blocked storage (private mode, frames): no offline copy
  }
}

export function createSnapshotStore<T>(area: string, storage: KeyValue | null = safeStorage()): SnapshotStore<T> {
  const dataKey = `offline:${area}:last`;
  const offKey = `offline:${area}:off`;
  const store = {
    isEnabled: () => storage?.getItem(offKey) !== '1',
    setEnabled(on: boolean) {
      if (on) storage?.removeItem(offKey);
      else {
        storage?.setItem(offKey, '1');
        store.clear();
      }
    },
    save(owner: string, value: T, now = new Date()) {
      if (!storage || !store.isEnabled()) return;
      try {
        storage.setItem(dataKey, JSON.stringify({ savedAt: now.toISOString(), owner, value }));
      } catch {
        // quota full: keep working online
      }
    },
    load(): Snapshot<T> | null {
      try {
        const raw = storage?.getItem(dataKey);
        return raw ? (JSON.parse(raw) as Snapshot<T>) : null;
      } catch {
        return null;
      }
    },
    clear() {
      storage?.removeItem(dataKey);
    },
  };
  return store;
}
