import { describe, expect, it } from 'vitest';
import { toothMarks } from './toothMarks';

describe('Шүдний диаграмын өнгө', () => {
  it('бичлэгтэй шүдийг эмчилсэн, төлөвлөгөөнд байгааг эмчлэх гэж ялгана', () => {
    expect(toothMarks([{ tooth: 11 }, { tooth: 11 }, { tooth: 21 }], [36])).toEqual({
      11: 'done',
      21: 'done',
      36: 'planned',
    });
  });

  it('эмчилсэн боловч дахин төлөвлөсөн шүдийг эмчлэх гэж харуулна', () => {
    expect(toothMarks([{ tooth: 36 }], [36])).toEqual({ 36: 'planned' });
  });

  it('юу ч байхгүй бол хоосон', () => {
    expect(toothMarks([], [])).toEqual({});
  });
});
