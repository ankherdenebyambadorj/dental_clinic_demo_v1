import { describe, expect, it } from 'vitest';
import { tabFromPath } from './useTabRoute';

const TABS = ['today', 'schedule', 'patients', 'profile'] as const;

describe('Табын хаяг', () => {
  it('хаягаас табыг уншина', () => {
    expect(tabFromPath('/doctor', TABS, '/doctor/schedule')).toBe('schedule');
    expect(tabFromPath('/doctor', TABS, '/doctor/patients/x')).toBe('patients');
  });

  it('үндсэн хаяг, үл мэдэх нэрэнд эхний таб', () => {
    expect(tabFromPath('/doctor', TABS, '/doctor')).toBe('today');
    expect(tabFromPath('/doctor', TABS, '/doctor/unknown')).toBe('today');
  });
});
