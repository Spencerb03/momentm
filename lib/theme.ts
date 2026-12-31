// Appearance: light/dark mode plus theme colors (lib/themeColors.ts).
// Saved to the account (profiles.theme) and cached on this device, so the
// <head> script can apply it before the page paints (no flash).
// "system" removes data-theme so the CSS follows the device's own setting
// (prefers-color-scheme). See the dark theme in app/globals.css.

import {
  cleanSettings,
  themeCss,
  type ThemeMode,
  type ThemeSettings,
} from "./themeColors";

export type ThemeChoice = ThemeMode;

export const THEME_KEY = "momentm.theme"; // mode (kept from before)
const SETTINGS_KEY = "momentm.themeSettings";
const CSS_KEY = "momentm.themeCss";
const STYLE_ID = "momentm-theme";

export function getTheme(): ThemeChoice {
  const saved =
    typeof window !== "undefined" ? localStorage.getItem(THEME_KEY) : null;
  return saved === "light" || saved === "dark" ? saved : "system";
}

export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
}

/** This device's copy of the settings (falls back to the old mode-only setting). */
export function cachedSettings(): ThemeSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return cleanSettings(JSON.parse(raw));
  } catch {
    // ignore bad data
  }
  return { ...cleanSettings(null), mode: getTheme() };
}

/** Applies settings to the page now and caches them on this device. */
export function applySettings(s: ThemeSettings) {
  applyTheme(s.mode);
  document.documentElement.toggleAttribute("data-match-logo", !!s.matchLogo);
  const css = themeCss(s);
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = css;
  localStorage.setItem(THEME_KEY, s.mode);
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  localStorage.setItem(CSS_KEY, css);
}

/** Runs in <head> before the page paints, so there's no flash of the wrong theme. */
export const THEME_SCRIPT = `try{var d=document,t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")d.documentElement.setAttribute("data-theme",t);if(JSON.parse(localStorage.getItem("${SETTINGS_KEY}")||"null")?.matchLogo===true)d.documentElement.setAttribute("data-match-logo","");var c=localStorage.getItem("${CSS_KEY}");if(c){var s=d.createElement("style");s.id="${STYLE_ID}";s.textContent=c;d.head.appendChild(s)}}catch(e){}`;
