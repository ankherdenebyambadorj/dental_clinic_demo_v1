import { Switch } from '../mobile/ui';
import { usePrefs } from '../shell/prefs';

/** Device setting for the phone apps: the moving video, or the still image only. */
export function MovingBackgroundSwitch() {
  const { prefs, set } = usePrefs();
  return (
    <Switch
      label="Хөдөлгөөнтэй дэвсгэр"
      checked={prefs.movingBackground}
      onChange={(movingBackground) => set({ movingBackground })}
    />
  );
}
