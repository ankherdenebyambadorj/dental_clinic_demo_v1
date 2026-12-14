import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildXlsx, columnName } from './xlsx';

describe('Excel файл', () => {
  it('баганын нэр A, Z, AA', () => {
    expect(columnName(0)).toBe('A');
    expect(columnName(25)).toBe('Z');
    expect(columnName(26)).toBe('AA');
  });

  it('хуудас, кирилл текст, тоо зөв бичигдэнэ; XML-д аюултай тэмдэгт escape хийгдэнэ', () => {
    const file = buildXlsx([
      {
        name: 'Орлого',
        rows: [
          ['Эмч', 'Дүн'],
          ['Демо <Бат> & Co', 150000],
        ],
      },
    ]);
    const parts = unzipSync(new Uint8Array(file));
    expect(Object.keys(parts)).toContain('xl/worksheets/sheet1.xml');
    const sheet = strFromU8(parts['xl/worksheets/sheet1.xml']);
    expect(sheet).toContain('Демо &lt;Бат&gt; &amp; Co');
    expect(sheet).toContain('<v>150000</v>');
    expect(strFromU8(parts['xl/workbook.xml'])).toContain('name="Орлого"');
  });
});
