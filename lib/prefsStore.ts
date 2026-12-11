// The current general preferences on this device (see lib/settingsStore.ts).
// Applying them also sets the week start for all date math and the
// reduced-motion flag on <html>.

import { setWeekStart } from "./dates";
import {
  cleanPrefs,
  DEFAULT_PREFS,
  PREFS_KEY,
  type Preferences,
} from "./preferences";
import { createSettingsStore } from "./settingsStore";

const store = createSettingsStore<Preferences>(
  PREFS_KEY,
  cleanPrefs,
  DEFAULT_PREFS,
  (p) => {
    setWeekStart(p.week_start);
    if (p.reduce_motion)
      document.documentElement.setAttribute("data-reduce-motion", "true");
    else document.documentElement.removeAttribute("data-reduce-motion");
  },
);

// Use this device's week start from the first render on.
if (typeof window !== "undefined") setWeekStart(store.get().week_start);

export const cachedPrefs = store.get;
export const applyPrefs = store.apply;
export const usePrefs = store.use;
