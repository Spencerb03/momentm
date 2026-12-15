// The current layout settings on this device (see lib/settingsStore.ts).
// Compact density and the nav position are also set on <html> (the <head>
// script does it on load).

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
    const html = document.documentElement;
    const flag = (name: string, on: boolean, value: string) =>
      on ? html.setAttribute(name, value) : html.removeAttribute(name);
    flag("data-density", l.density === "compact", "compact");
    flag("data-nav-side", l.navSide === "right", "right");
    flag("data-phone-bar", l.phoneBar === "top", "top");
  },
);

export const cachedLayout = store.get;
export const applyLayout = store.apply;
export const useLayout = store.use;
