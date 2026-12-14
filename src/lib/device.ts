export interface DeviceInfo {
  cores: number | null;
  memoryGb: number | null;
  saveData: boolean;
}

/** A cheap phone: few cores, little memory, or the user asked to save data. Unknown means capable. */
export function isLowEndDevice(d: DeviceInfo): boolean {
  if (d.saveData) return true;
  if (d.cores !== null && d.cores <= 2) return true;
  return d.memoryGb !== null && d.memoryGb <= 2;
}

interface NavigatorHints {
  hardwareConcurrency?: number;
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

export function deviceInfo(nav: NavigatorHints = navigator as NavigatorHints): DeviceInfo {
  return {
    cores: typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0 ? nav.hardwareConcurrency : null,
    memoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    saveData: nav.connection?.saveData === true,
  };
}

/** Marks <html data-lite> once, so CSS turns off blur and motion on a cheap phone. */
export function markLowEndDevice(): boolean {
  const lite = isLowEndDevice(deviceInfo());
  if (lite) document.documentElement.dataset.lite = '1';
  return lite;
}
