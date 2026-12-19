import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AUDIT_LABELS, auditActionLabel } from './audit-actions';

/** Every non-test server source file. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'test' ? [] : sources(path);
    return path.endsWith('.ts') && !path.endsWith('.test.ts') ? [path] : [];
  });
}

/** Action codes written as literals: writeAudit(…, …, 'x.y'), action: 'x.y' and audit constants. */
function writtenActions(): Set<string> {
  const found = new Set<string>();
  const patterns = [
    /writeAudit\(\s*[^,]+,\s*(?:\{[^}]*\}|[^,]+),\s*'([a-z_]+\.[a-z_]+)'/g,
    /audit\(\s*[^,]+,\s*'([a-z_]+\.[a-z_]+)'/g,
    /action:\s*'([a-z_]+\.[a-z_]+)'/g,
    /const [A-Z_]+ = '([a-z_]+\.[a-z_]+_(?:failed|request))'/g,
  ];
  for (const file of sources(join(__dirname, '..'))) {
    const text = readFileSync(file, 'utf8');
    for (const re of patterns) for (const m of text.matchAll(re)) found.add(m[1]);
  }
  return found;
}

describe('аудитын үйлдлийн монгол нэр', () => {
  it('кодонд бичигдсэн аудитын үйлдэл бүр монгол нэртэй (нэргүй бол унана)', () => {
    const written = [...writtenActions()];
    expect(written.length).toBeGreaterThan(80);
    expect(written.filter((a) => !(a in AUDIT_LABELS))).toEqual([]);
  });

  it('нэр бүр кирилл үсэгтэй, код агуулахгүй', () => {
    for (const [code, label] of Object.entries(AUDIT_LABELS)) {
      expect(label, code).toMatch(/[А-Яа-яӨөҮүЁё]{3}/);
      expect(label, code).not.toContain('.');
      expect(label, code).not.toContain('_');
    }
  });

  it('жишээ: report.export → «Тайлан татсан»; мэдэгдэхгүй код «Бусад үйлдэл»', () => {
    expect(auditActionLabel('report.export')).toBe('Тайлан татсан');
    expect(auditActionLabel('payment.void')).toBe('Төлбөр хүчингүй болгосон');
    expect(auditActionLabel('material.create')).toBe('Бараа нэмсэн');
    expect(auditActionLabel('weird.thing')).toBe('Бусад үйлдэл');
  });
});
