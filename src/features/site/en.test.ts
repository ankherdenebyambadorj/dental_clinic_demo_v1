import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EN } from './en';
import { pick, translate } from './i18n';
import { SITE_PAGES } from './pages';

const DIR = path.dirname(new URL(import.meta.url).pathname);
const CYRILLIC = /[А-Яа-яӨөҮүЁё]/;
/** Icons.tsx only matches service names to icons; it shows no text. */
const FILES = readdirSync(DIR).filter((f) => f.endsWith('.tsx') && f !== 'Icons.tsx');

function source(file: string): string {
  return readFileSync(path.join(DIR, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
}

function mongolianLiterals(code: string): string[] {
  const found: string[] = [];
  for (const m of code.matchAll(/'([^'\n]*)'|"([^"\n]*)"/g)) {
    const text = m[1] ?? m[2] ?? '';
    if (CYRILLIC.test(text)) found.push(text);
  }
  return found;
}

describe('Вэбсайтын англи орчуулга', () => {
  it('вэбсайтын бүх монгол текст англи орчуулгатай', () => {
    const missing: string[] = [];
    for (const file of FILES) {
      for (const text of mongolianLiterals(source(file))) {
        if (!(text in EN)) missing.push(`${file}: ${text}`);
      }
    }
    for (const p of SITE_PAGES) if (!(p.label in EN)) missing.push(`pages.ts: ${p.label}`);
    expect(missing).toEqual([]);
  });

  it('JSX дотор t()-гүй монгол текст үлдээгүй', () => {
    const bare: string[] = [];
    for (const file of FILES) {
      const code = source(file);
      // Text between tags; quoted strings there are TypeScript (generics), not JSX text.
      for (const m of code.matchAll(/>([^<>{}]*)</g)) {
        if (CYRILLIC.test(m[1].replace(/'[^'\n]*'|"[^"\n]*"/g, ''))) bare.push(`${file}: ${m[1].trim()}`);
      }
      for (const m of code.matchAll(/`[^`]*`/g)) {
        const outside = m[0].replace(/\$\{[^}]*\}/g, '');
        if (CYRILLIC.test(outside)) bare.push(`${file}: ${m[0]}`);
      }
    }
    expect(bare).toEqual([]);
  });

  it('англи орчуулга хоосон биш, кирилл үсэггүй', () => {
    const bad = Object.entries(EN).filter(([, en]) => !en.trim() || CYRILLIC.test(en.replace(/\{name\}/g, '')));
    expect(bad).toEqual([]);
  });

  it('монгол хэл сонгосон бол монголоор, англи бол англиар', () => {
    expect(translate('mn', 'Цаг захиалах')).toBe('Цаг захиалах');
    expect(translate('en', 'Цаг захиалах')).toBe(EN['Цаг захиалах']);
  });

  it('админы англи талбар хоосон бол монгол текстийг харуулна', () => {
    expect(pick('en', 'Өвдөх үү?', 'Does it hurt?')).toBe('Does it hurt?');
    expect(pick('en', 'Өвдөх үү?', '  ')).toBe('Өвдөх үү?');
    expect(pick('mn', 'Өвдөх үү?', 'Does it hurt?')).toBe('Өвдөх үү?');
  });
});
