// Theme colors: presets, custom colors, and turning them into the app's CSS
// variables. Pure functions (no DOM, no database) so they're easy to test.
//
// Rules:
// - The Default theme adds no overrides, so the app looks exactly as before.
// - Primary drives buttons, links, navigation, selections, and charts;
//   secondary drives progress bars, badges, and highlights.
// - Colors are nudged (darker on light cards, lighter on dark cards) until
//   they reach 4.5:1 contrast, so text in those colors stays readable.
//   Button text is white or near-black, whichever reads better.
// - Success and danger colors are never changed by a theme.
// - Custom background/card colors pick light or dark text automatically.

export type ThemeMode = "system" | "light" | "dark";
export type Surfaces = { bg?: string; surface?: string };

export type ThemeColors = {
  primary: string;
  secondary: string;
  light?: Surfaces; // optional background/card colors per mode
  dark?: Surfaces;
};

export type SavedTheme = { id: string; name: string; colors: ThemeColors };

export type ThemeSettings = {
  mode: ThemeMode;
  theme: string; // preset id, a saved theme's id, or "custom"
  colors: ThemeColors;
  saved: SavedTheme[];
};

export type Preset = { id: string; name: string; colors: ThemeColors };

export const PRESETS: Preset[] = [
  {
    id: "default",
    name: "Default",
    colors: { primary: "#2563eb", secondary: "#2563eb" },
  },
  {
    id: "evergreen",
    name: "Evergreen",
    colors: {
      primary: "#2f7d4f",
      secondary: "#b7791f",
      light: { bg: "#f4f7f4" },
      dark: { bg: "#0d1310", surface: "#151c18" },
    },
  },
  {
    id: "ocean",
    name: "Ocean",
    colors: {
      primary: "#0e7490",
      secondary: "#2563eb",
      light: { bg: "#f2f7fa" },
      dark: { bg: "#0a1217", surface: "#121c22" },
    },
  },
  {
    id: "cougar",
    name: "Cougar",
    colors: {
      primary: "#981e32",
      secondary: "#5e6a71",
      light: { bg: "#f7f5f5" },
      dark: { bg: "#141011", surface: "#1d1819" },
    },
  },
  {
    id: "sunset",
    name: "Sunset",
    colors: {
      primary: "#c2410c",
      secondary: "#be185d",
      light: { bg: "#fbf6f2" },
      dark: { bg: "#15100d", surface: "#1e1714" },
    },
  },
  {
    id: "midnight",
    name: "Midnight",
    colors: {
      primary: "#4f46e5",
      secondary: "#7c3aed",
      light: { bg: "#f3f4fb" },
      dark: { bg: "#0a0d1a", surface: "#121729" },
    },
  },
  {
    id: "minimal",
    name: "Minimal",
    colors: {
      primary: "#374151",
      secondary: "#6b7280",
      light: { bg: "#ffffff" },
      dark: { bg: "#111111", surface: "#1a1a1a" },
    },
  },
];

/** Quick color choices shown next to the color picker. */
export const SWATCHES = [
  "#2563eb",
  "#0e7490",
  "#2f7d4f",
  "#65a30d",
  "#b7791f",
  "#c2410c",
  "#981e32",
  "#be185d",
  "#7c3aed",
  "#374151",
];

export const DEFAULT_SETTINGS: ThemeSettings = {
  mode: "system",
  theme: "default",
  colors: PRESETS[0].colors,
  saved: [],
};

// The app's built-in colors (match app/globals.css).
const BASE = {
  light: {
    bg: "#f6f7f9",
    surface: "#ffffff",
    text: "#1a1d23",
    muted: "#5f6672",
    border: "#e2e5ea",
  },
  dark: {
    bg: "#0f1115",
    surface: "#181b21",
    text: "#e8eaed",
    muted: "#9aa1ad",
    border: "#2c313a",
  },
};

// ---------- color math ----------

export const isHex = (s: unknown): s is string =>
  typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s);

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const toHex = ([r, g, b]: number[]) =>
  "#" +
  [r, g, b]
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

/** Mix a → b by t (0 = a, 1 = b). */
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export const isDark = (hex: string) => luminance(hex) < 0.18;

/** Nudge `color` toward black or white until it reaches `target` contrast on `surface`. */
export function readable(color: string, surface: string, target = 4.5): string {
  if (contrast(color, surface) >= target) return color;
  const toward = isDark(surface) ? "#ffffff" : "#000000";
  for (let t = 0.05; t <= 1; t += 0.05) {
    const c = mix(color, toward, t);
    if (contrast(c, surface) >= target) return c;
  }
  return toward;
}

// ---------- settings → CSS variables ----------

export type ThemeVars = Record<string, string>;

// The Default theme's exact values (app/globals.css), used for its preview.
const DEFAULT_ACCENT = {
  light: { accent: "#2563eb", soft: "#e8efff" },
  dark: { accent: "#5b8ff5", soft: "#1d2a45" },
};

export function themeVars(
  colors: ThemeColors,
  mode: "light" | "dark",
): ThemeVars {
  const base = BASE[mode];
  if (isDefaultColors(colors)) {
    const a = DEFAULT_ACCENT[mode];
    return {
      "--color-bg": base.bg,
      "--color-surface": base.surface,
      "--color-text": base.text,
      "--color-text-muted": base.muted,
      "--color-border": base.border,
      "--color-accent": a.accent,
      "--color-accent-soft": a.soft,
      "--color-on-accent": "#ffffff",
      "--color-secondary": a.accent,
      "--color-secondary-soft": a.soft,
      "color-scheme": mode,
    };
  }
  const custom = colors[mode] ?? {};
  const surface = isHex(custom.surface) ? custom.surface : base.surface;
  const bg = isHex(custom.bg) ? custom.bg : base.bg;
  // A custom card color picks its own text colors.
  const customSurface = isHex(custom.surface);
  const darkCard = isDark(surface);
  const text = customSurface
    ? darkCard
      ? BASE.dark.text
      : BASE.light.text
    : base.text;
  const muted = customSurface
    ? readable(mix(text, surface, 0.4), surface, 4.5)
    : base.muted;
  const border = customSurface
    ? mix(text, surface, darkCard ? 0.82 : 0.86)
    : base.border;

  const accent = readable(colors.primary, surface);
  const secondary = readable(colors.secondary, surface);
  const onAccent =
    contrast("#ffffff", accent) >= contrast("#111418", accent)
      ? "#ffffff"
      : "#111418";
  const soft = darkCard ? 0.78 : 0.88;

  return {
    "--color-bg": bg,
    "--color-surface": surface,
    "--color-text": text,
    "--color-text-muted": muted,
    "--color-border": border,
    "--color-accent": accent,
    "--color-accent-soft": mix(accent, surface, soft),
    "--color-on-accent": onAccent,
    "--color-secondary": secondary,
    "--color-secondary-soft": mix(secondary, surface, soft),
    "color-scheme": darkCard ? "dark" : "light",
  };
}

/** Whether a color had to be adjusted for readability in either mode. */
export function adjustedColors(
  colors: ThemeColors,
): ("primary" | "secondary")[] {
  const out: ("primary" | "secondary")[] = [];
  for (const key of ["primary", "secondary"] as const) {
    const changed = (["light", "dark"] as const).some(
      (m) =>
        themeVars(colors, m)[
          key === "primary" ? "--color-accent" : "--color-secondary"
        ].toLowerCase() !== colors[key].toLowerCase(),
    );
    if (changed) out.push(key);
  }
  return out;
}

const block = (selector: string, vars: ThemeVars) =>
  `${selector}{${Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(";")}}`;

/**
 * The CSS that applies a theme, or "" for the unchanged Default theme.
 * Selectors are one step more specific than app/globals.css so they win
 * without !important, and the dark rules still follow data-theme / System.
 */
export function themeCss(s: ThemeSettings): string {
  if (isDefaultColors(s.colors)) return "";
  const light = themeVars(s.colors, "light");
  const dark = themeVars(s.colors, "dark");
  return [
    block("html:root", light),
    block('html:root[data-theme="dark"]', dark),
    `@media (prefers-color-scheme: dark){${block('html:root:not([data-theme="light"])', dark)}}`,
  ].join("");
}

export function isDefaultColors(c: ThemeColors): boolean {
  const d = PRESETS[0].colors;
  const noSurfaces = (s?: Surfaces) =>
    !s || (!isHex(s.bg) && !isHex(s.surface));
  return (
    c.primary.toLowerCase() === d.primary &&
    c.secondary.toLowerCase() === d.secondary &&
    noSurfaces(c.light) &&
    noSurfaces(c.dark)
  );
}

// ---------- reading saved settings safely ----------

function cleanSurfaces(s: unknown): Surfaces | undefined {
  if (!s || typeof s !== "object") return undefined;
  const { bg, surface } = s as Surfaces;
  const out: Surfaces = {};
  if (isHex(bg)) out.bg = bg;
  if (isHex(surface)) out.surface = surface;
  return out.bg || out.surface ? out : undefined;
}

export function cleanColors(c: unknown): ThemeColors {
  const x = (c ?? {}) as Partial<ThemeColors>;
  return {
    primary: isHex(x.primary) ? x.primary : DEFAULT_SETTINGS.colors.primary,
    secondary: isHex(x.secondary)
      ? x.secondary
      : DEFAULT_SETTINGS.colors.secondary,
    ...(cleanSurfaces(x.light) && { light: cleanSurfaces(x.light) }),
    ...(cleanSurfaces(x.dark) && { dark: cleanSurfaces(x.dark) }),
  };
}

/** Anything read from storage → valid settings (bad parts fall back to defaults). */
export function cleanSettings(raw: unknown): ThemeSettings {
  const x = (raw ?? {}) as Partial<ThemeSettings>;
  const mode: ThemeMode =
    x.mode === "light" || x.mode === "dark" ? x.mode : "system";
  const saved = Array.isArray(x.saved)
    ? x.saved
        .filter(
          (t): t is SavedTheme =>
            !!t && typeof t.id === "string" && typeof t.name === "string",
        )
        .slice(0, 20)
        .map((t) => ({
          id: t.id,
          name: t.name.slice(0, 30),
          colors: cleanColors(t.colors),
        }))
    : [];
  return {
    mode,
    theme: typeof x.theme === "string" ? x.theme : "default",
    colors: cleanColors(x.colors),
    saved,
  };
}

/** The preset or saved theme with these exact colors, else "custom". */
export function matchTheme(colors: ThemeColors, saved: SavedTheme[]): string {
  const same = (a: ThemeColors) =>
    JSON.stringify(cleanColors(a)) === JSON.stringify(cleanColors(colors));
  return (
    PRESETS.find((p) => same(p.colors))?.id ??
    saved.find((t) => same(t.colors))?.id ??
    "custom"
  );
}

export function validateThemeName(
  name: string,
  saved: SavedTheme[],
): string | null {
  const n = name.trim();
  if (!n) return "Give your theme a name.";
  if (n.length > 30) return "Names can be up to 30 characters.";
  if (
    [...PRESETS, ...saved].some((t) => t.name.toLowerCase() === n.toLowerCase())
  )
    return "That name is already used.";
  if (saved.length >= 20)
    return "You can save up to 20 themes. Delete one first.";
  return null;
}
