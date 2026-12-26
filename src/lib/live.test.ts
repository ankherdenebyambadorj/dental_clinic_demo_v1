import { describe, expect, it } from 'vitest';
import { sameOrNew } from './live';

describe('Шууд шинэчлэл: өөрчлөгдөөгүй өгөгдөл', () => {
  it('ижил агуулгатай бол хуучин объектыг хэвээр үлдээнэ, өөр бол шинийг авна', () => {
    const old = { items: [{ id: 'a', title: 'Хурал' }] };
    expect(sameOrNew(old, { items: [{ id: 'a', title: 'Хурал' }] })).toBe(old);
    const changed = { items: [{ id: 'a', title: 'Хурал 17:00' }] };
    expect(sameOrNew(old, changed)).toBe(changed);
    expect(sameOrNew(null, changed)).toBe(changed);
  });
});
