import { describe, expect, it } from 'vitest';
import { sectionsFor, tabsFor } from './sections';

const ids = (tabs: { id: string }[]) => tabs.map((t) => t.id);

describe('цэс ба таб эрхээр', () => {
  it('админ бүх хэсэг ба Эмнэлэг табыг харна', () => {
    expect(sectionsFor('admin')).toEqual(['home', 'booking', 'treatment', 'patients', 'payments', 'profile']);
    expect(ids(tabsFor('profile', 'admin', []))).toContain('clinic');
  });

  it('ресепшн Эмчилгээ, Эмнэлэг табыг харахгүй', () => {
    expect(sectionsFor('reception')).not.toContain('treatment');
    expect(ids(tabsFor('profile', 'reception', []))).not.toContain('clinic');
  });

  it('эмч Төлбөр харахгүй; баталгаажуулах хүсэлтийн таб хэнд ч байхгүй', () => {
    expect(sectionsFor('doctor')).not.toContain('payments');
    expect(ids(tabsFor('booking', 'doctor', []))).toEqual(['day']);
    expect(ids(tabsFor('booking', 'reception', []))).toEqual(['day']);
    expect(ids(tabsFor('booking', 'admin', []))).toEqual(['day']);
  });

  it('Нүүр таб өрөөний жагсаалтаас үүснэ, админд хугацааны таб', () => {
    expect(ids(tabsFor('home', 'reception', [{ id: 'r1', label: '101' }]))).toEqual(['r1', 'waiting']);
    expect(ids(tabsFor('home', 'admin', [{ id: 'r1', label: '101' }]))).toEqual(['today', 'week', 'month']);
  });

  it('аудит, буцаалтын хүсэлтийн табыг зөвхөн админ харна', () => {
    expect(ids(tabsFor('profile', 'admin', []))).toContain('audit');
    expect(ids(tabsFor('payments', 'admin', []))).toContain('refunds');
    expect(ids(tabsFor('profile', 'reception', []))).not.toContain('audit');
    expect(ids(tabsFor('payments', 'reception', []))).not.toContain('refunds');
    expect(ids(tabsFor('payments', 'reception', []))).toContain('closing');
    expect(ids(tabsFor('payments', 'admin', []))).toContain('closing');
    expect(ids(tabsFor('profile', 'doctor', []))).not.toContain('audit');
  });

  it('хуваарь, чөлөөний таб бүх хүнд; хүсэлт, ирц зөвхөн админд; ТВ эмчид харагдахгүй', () => {
    for (const role of ['admin', 'reception', 'doctor'] as const) {
      expect(ids(tabsFor('profile', role, []))).toContain('schedule');
    }
    expect(ids(tabsFor('profile', 'admin', []))).toContain('requests');
    expect(ids(tabsFor('profile', 'admin', []))).toContain('reports');
    expect(ids(tabsFor('profile', 'reception', []))).not.toContain('reports');
    expect(ids(tabsFor('profile', 'reception', []))).not.toContain('requests');
    expect(ids(tabsFor('profile', 'doctor', []))).not.toContain('requests');
    // The waiting room TV was removed in round 2 (change 11).
    for (const role of ['admin', 'reception', 'doctor'] as const) {
      expect(ids(tabsFor('profile', role, []))).not.toContain('tv');
    }
  });

  it('вэбсайтын таб (FAQ, урамшуулал, блог) зөвхөн админд', () => {
    expect(ids(tabsFor('profile', 'admin', []))).toContain('website');
    expect(ids(tabsFor('profile', 'reception', []))).not.toContain('website');
    expect(ids(tabsFor('profile', 'doctor', []))).not.toContain('website');
  });
});
