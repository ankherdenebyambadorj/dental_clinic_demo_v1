import { describe, expect, it } from 'vitest';
import { isLowEndDevice } from './device';

describe('Хямд утасны горим', () => {
  it('2 цөмтэй, 2GB санах ойтой утсыг хөнгөн горимд оруулна', () => {
    expect(isLowEndDevice({ cores: 2, memoryGb: 2, saveData: false })).toBe(true);
  });

  it('"Data saver" асаасан үед хөнгөн горим', () => {
    expect(isLowEndDevice({ cores: 8, memoryGb: 8, saveData: true })).toBe(true);
  });

  it('хүчтэй төхөөрөмж, мэдээлэлгүй хөтөч бол бүтэн горим', () => {
    expect(isLowEndDevice({ cores: 8, memoryGb: 8, saveData: false })).toBe(false);
    expect(isLowEndDevice({ cores: null, memoryGb: null, saveData: false })).toBe(false);
  });
});
