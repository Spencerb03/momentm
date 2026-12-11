// The current layout settings on this device (see lib/settingsStore.ts).
// Compact density is also set on <html> (the <head> script does it on load).

import {
  cleanLayout,
  DEFAULT_LAYOUT,
  LAYOUT_KEY,
  type LayoutSettings,
} from "./layout";
import { createSettingsStore } from "./settingsStore";

const store = createSettingsStore<LayoutSettings>(
  LAYOUT_KEY,
  cleanLayout,
  DEFAULT_LAYOUT,
  (l) => {
    if (l.density === "compact")
      document.documentElement.setAttribute("data-density", "compact");
    else document.documentElement.removeAttribute("data-density");
  },
);

export const cachedLayout = store.get;
export const applyLayout = store.apply;
export const useLayout = store.use;
