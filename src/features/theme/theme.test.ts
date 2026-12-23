import { describe, expect, it } from 'vitest';
import { applyTheme, savedTheme, themedArea, THEME_KEY } from './theme';

const store = (value: string | null) => ({ getItem: (k: string) => (k === THEME_KEY ? value : null) });

describe('Сайтын загвар (цайвар/харанхуй)', () => {
  it('анхдагч нь цайвар, хадгалсан харанхуйг уншина', () => {
    expect(savedTheme(store(null))).toBe('light');
    expect(savedTheme(store('dark'))).toBe('dark');
    expect(savedTheme(store('purple'))).toBe('light');
    expect(savedTheme(null)).toBe('light');
  });

  it('хадгалах сан хаалттай бол цайвар', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
    };
    expect(savedTheme(blocked)).toBe('light');
  });

  it('вэбсайт, /book, /app харанхуй болно; ажилтан, эмчийн апп үргэлж цайвар', () => {
    expect(themedArea('site')).toBe(true);
    expect(themedArea('booking')).toBe(true);
    expect(themedArea('patient')).toBe(true);
    expect(themedArea('staff')).toBe(false);
    expect(themedArea('doctor')).toBe(false);
  });

  it('html[data-theme]-г зөвхөн загвартай хэсэгт тавина', () => {
    const root = { dataset: {} as DOMStringMap } as HTMLElement;
    applyTheme(root, 'patient', 'dark');
    expect(root.dataset.theme).toBe('dark');
    applyTheme(root, 'staff', 'dark');
    expect(root.dataset.theme).toBeUndefined();
    applyTheme(root, 'site', 'dark');
    applyTheme(root, 'site', 'light');
    expect(root.dataset.theme).toBeUndefined();
  });
});
