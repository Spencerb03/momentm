"use client";
// Applies the account's saved appearance, layout, and preferences when the app opens (so
// settings chosen on another device show up here too). The <head> script has
// already applied this device's cached copy, so this only matters when they
// differ. Each part fails quietly if its column doesn't exist yet.

import { useEffect } from "react";
import { getLayoutSettings } from "@/lib/data/layout";
import { getPreferences } from "@/lib/data/preferences";
import { applyPrefs } from "@/lib/prefsStore";
import { getThemeSettings } from "@/lib/data/theme";
import { applyLayout } from "@/lib/layoutStore";
import { applySettings } from "@/lib/theme";

export default function ThemeSync() {
  useEffect(() => {
    getThemeSettings()
      .then((s) => s && applySettings(s))
      .catch(() => {});
    getLayoutSettings()
      .then((l) => l && applyLayout(l))
      .catch(() => {});
    getPreferences()
      .then((p) => p && applyPrefs(p))
      .catch(() => {});
  }, []);
  return null;
}
