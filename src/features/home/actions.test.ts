import { describe, expect, it } from 'vitest';
import { mainAction, runsTheDay } from './actions';

describe('Төлөв бүрийн үндсэн үйлдэл', () => {
  it('ресепшн: төлөв бүрт нэг үйлдэл', () => {
    expect(mainAction('requested', 'reception').label).toBe('Баталгаажуулах');
    expect(mainAction('confirmed', 'reception').label).toBe('Ирсэн');
    expect(mainAction('arrived', 'reception').label).toBe('Өрөөнд оруулах');
    expect(mainAction('done', 'reception').label).toBe('Тооцоо');
    expect(mainAction('cancelled', 'reception').label).toBe('Дахин захиалах');
  });
  it('ресепшн эмчилгээг дуусгахгүй, эмч дуусгана', () => {
    expect(mainAction('in_treatment', 'reception').disabledReason).toBe('Эмч дуусгана');
    expect(mainAction('in_treatment', 'doctor').disabledReason).toBeUndefined();
  });
  it('эмч баталгаажуулах, тооцоо хийхгүй', () => {
    expect(mainAction('requested', 'doctor').disabledReason).toBeDefined();
    expect(mainAction('done', 'doctor').disabledReason).toBeDefined();
    expect(mainAction('arrived', 'doctor').disabledReason).toBeUndefined();
  });
});

describe('Админ өдрийг зөвхөн харна', () => {
  it('админд жагсаалтын үйлдэл байхгүй; ресепшн, эмчид байна', () => {
    expect(runsTheDay('admin')).toBe(false);
    expect(runsTheDay('reception')).toBe(true);
    expect(runsTheDay('doctor')).toBe(true);
  });
});
