// Appearance setting (System / Light / Dark), saved on this device.
// "system" removes data-theme so the CSS follows the device's own setting
// (prefers-color-scheme). See the dark theme in app/globals.css.

export type ThemeChoice = "system" | "light" | "dark";

export const THEME_KEY = "momentm.theme";

export function getTheme(): ThemeChoice {
  const saved = typeof window !== "undefined" ? localStorage.getItem(THEME_KEY) : null;
  return saved === "light" || saved === "dark" ? saved : "system";
}

export function setTheme(choice: ThemeChoice) {
  localStorage.setItem(THEME_KEY, choice);
  applyTheme(choice);
}

export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
}

/** Runs in <head> before the page paints, so there's no flash of the wrong theme. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;
