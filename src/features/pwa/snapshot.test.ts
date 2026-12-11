import { describe, expect, it } from 'vitest';
import { createSnapshotStore } from './snapshot';

function memory() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    keys: () => [...m.keys()],
  };
}

describe('Сүлжээгүй үеийн хадгалалт', () => {
  it('сүүлийн өгөгдлийг хадгалж, буцааж уншина', () => {
    const store = createSnapshotStore<{ n: number }>('app', memory());
    store.save('patient-1', { n: 1 }, new Date('2026-12-14T00:00:00Z'));
    expect(store.load()).toEqual({ savedAt: '2026-12-14T00:00:00.000Z', owner: 'patient-1', value: { n: 1 } });
  });

  it('унтраавал устгаж, дахин хадгалахгүй', () => {
    const mem = memory();
    const store = createSnapshotStore<{ n: number }>('app', mem);
    store.save('p', { n: 1 });
    store.setEnabled(false);
    expect(store.load()).toBeNull();
    store.save('p', { n: 2 });
    expect(store.load()).toBeNull();
    expect(store.isEnabled()).toBe(false);
  });

  it('хэсэг бүр (app, doctor) тусдаа', () => {
    const mem = memory();
    createSnapshotStore('app', mem).save('p', 1);
    expect(createSnapshotStore('doctor', mem).load()).toBeNull();
  });

  it('storage хаалттай бол алдаагүй ажиллана', () => {
    const store = createSnapshotStore('app', null);
    store.save('p', 1);
    expect(store.load()).toBeNull();
  });
});
