import { describe, expect, it } from 'vitest';
import { comparePair } from './beforeAfter';

const photo = (id: string, photoKind: 'before' | 'after' | null, createdAt: string, mimeType = 'image/jpeg') => ({
  id,
  photoKind,
  createdAt,
  mimeType,
});

describe('Өмнө, дараах зураг', () => {
  it('хамгийн сүүлийн өмнөх ба дараах зургийг сонгоно', () => {
    const pair = comparePair([
      photo('b1', 'before', '2026-12-01T01:00:00Z'),
      photo('b2', 'before', '2026-12-02T01:00:00Z'),
      photo('a1', 'after', '2026-12-10T01:00:00Z'),
      photo('x', null, '2026-12-11T01:00:00Z'),
    ]);
    expect(pair?.before.id).toBe('b2');
    expect(pair?.after.id).toBe('a1');
  });
  it('нэг тал дутуу эсвэл PDF бол харьцуулахгүй', () => {
    expect(comparePair([photo('b1', 'before', '2026-12-01T01:00:00Z')])).toBeNull();
    expect(
      comparePair([
        photo('b1', 'before', '2026-12-01T01:00:00Z'),
        photo('a1', 'after', '2026-12-02T01:00:00Z', 'application/pdf'),
      ]),
    ).toBeNull();
  });
});
