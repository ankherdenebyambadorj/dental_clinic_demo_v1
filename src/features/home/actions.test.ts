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
  // Round 2: this used to be the other way round.
  it('ресепшн эмчилгээг дуусгана, эмч дуусгахгүй', () => {
    expect(mainAction('in_treatment', 'reception').disabledReason).toBeUndefined();
    expect(mainAction('in_treatment', 'doctor').disabledReason).toBe('Ресепшн дуусгана');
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
