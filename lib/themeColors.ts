// Theme colors: presets, custom colors, and turning them into the app's CSS
// variables. Pure functions (no DOM, no database) so they're easy to test.
//
// Rules:
// - The Default theme adds no overrides, so the app looks exactly as before.
// - Primary drives buttons, links, navigation, selections, and charts;
//   secondary drives progress bars, badges, and highlights; selection fills the
//   chosen option in choice buttons (Run/Walk, weekdays, moods). Each preset
//   has its own selection color, a different hue from its primary so a
//   selected option never looks like a button; custom themes without one use
//   primary.
// - Fills (buttons, progress bars, chart bars) use the exact color picked.
//   Only text in a theme color is adjusted: it's made lighter on dark cards
//   (darker on light ones) until it reaches 4.5:1 contrast. The adjustment
//   keeps the color's hue and saturation, so crimson becomes a brighter red,
//   not a washed-out pink. Button text is white or near-black, whichever
//   reads better on the fill.
// - Success and danger colors are never changed by a theme.
// - Custom background/card colors pick light or dark text automatically.

export type ThemeMode = "system" | "light" | "dark";
export type Surfaces = { bg?: string; surface?: string };

export type ThemeColors = {
  primary: string;
  secondary: string;
  selection?: string; // selected choice buttons; missing = same as primary
  light?: Surfaces; // optional background/card colors per mode
  dark?: Surfaces;
};

export type SavedTheme = { id: string; name: string; colors: ThemeColors };

export type ThemeSettings = {
  matchLogo?: boolean;
  mode: ThemeMode;
  theme: string; // preset id, a saved theme's id, or "custom"
  colors: ThemeColors;
  saved: SavedTheme[];
};

export type Preset = { id: string; name: string; colors: ThemeColors };

export const PRESETS: Preset[] = [
  {
    id: "default",
    name: "Classic",
    colors: { primary: "#2563eb", secondary: "#2563eb" },
  },
  // Every other preset sets its own background and card colors in both modes,
  // so picking one changes the whole look, not just buttons and badges.
  {
    id: "eucalyptus",
    name: "Eucalyptus",
    colors: {
      primary: "#24443b", secondary: "#bfe6b7", selection: "#497762",
      light: { bg: "#fbf4de", surface: "#fffdf6" },
      dark: { bg: "#10231e", surface: "#19342c" },
    },
  },
  {
    id: "evergreen",
    name: "Evergreen",
    colors: {
      primary: "#2f7d4f",
      secondary: "#b7791f",
      selection: "#2563eb",
      light: { bg: "#e6efe8", surface: "#f8fbf8" },
      dark: { bg: "#0b1510", surface: "#14231b" },
    },
  },
  {
    id: "ocean",
    name: "Ocean",
    colors: {
      primary: "#0e7490",
      secondary: "#2563eb",
      selection: "#c2410c",
      light: { bg: "#e2eef4", surface: "#f7fbfd" },
      dark: { bg: "#08141b", surface: "#10212b" },
    },
  },
  {
    // Official WSU crimson (PMS 201 C) and gray (PMS 7540 C), brand.wsu.edu/colors
    id: "cougar",
    name: "Cougar",
    colors: {
      primary: "#a60f2d",
      secondary: "#4d4d4d",
      selection: "#8d9093", // silver (dark text), lighter than the gray secondary
      light: { bg: "#e9e7e7", surface: "#ffffff" },
      dark: { bg: "#141414", surface: "#232323" },
    },
  },
  {
    id: "sunset",
    name: "Sunset",
    colors: {
      primary: "#c2410c",
      secondary: "#be185d",
      selection: "#0f766e",
      light: { bg: "#f7e9df", surface: "#fffaf6" },
      dark: { bg: "#1a110c", surface: "#281a14" },
    },
  },
  {
    id: "midnight",
    name: "Midnight",
    colors: {
      primary: "#4f46e5",
      secondary: "#7c3aed",
      selection: "#b45309",
      light: { bg: "#e7e8f7", surface: "#f9f9fe" },
      dark: { bg: "#0b0e22", surface: "#161b36" },
    },
  },
  {
    id: "minimal",
    name: "Minimal",
    colors: {
      primary: "#374151",
      secondary: "#6b7280",
      selection: "#2563eb",
      light: { bg: "#efefef", surface: "#ffffff" },
      dark: { bg: "#0d0d0d", surface: "#1a1a1a" },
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
  "#a60f2d",
  "#be185d",
  "#7c3aed",
  "#374151",
];

export const DEFAULT_SETTINGS: ThemeSettings = {
  mode: "system",
  theme: "eucalyptus",
  colors: PRESETS[1].colors,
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

function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function fromHsl(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return toHex([f(0), f(8), f(4)].map((v) => v * 255));
}

/**
 * Lighten (on dark cards) or darken (on light cards) `color` until it reaches
 * `target` contrast on `surface`. Changes lightness only, so the color keeps
 * its hue and stays vivid.
 */
export function readable(color: string, surface: string, target = 4.5): string {
  if (contrast(color, surface) >= target) return color;
  const [h, s, l] = toHsl(color);
  const up = isDark(surface);
  for (let i = 1; i <= 40; i++) {
    const nl = up ? l + ((1 - l) * i) / 40 : l - (l * i) / 40;
    const c = fromHsl(h, s, nl);
    if (contrast(c, surface) >= target) return c;
  }
  return up ? "#ffffff" : "#000000";
}

// ---------- settings → CSS variables ----------

export type ThemeVars = Record<string, string>;

/** Default theme's selection color (matches --color-select in app/globals.css). */
export const DEFAULT_SELECTION = "#7c3aed";

/** The color selected choice buttons use with these theme colors. */
export function selectionColor(c: ThemeColors): string {
  if (isHex(c.selection)) return c.selection;
  return isDefaultColors(c) ? DEFAULT_SELECTION : c.primary;
}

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
      "--color-accent-fill": a.accent,
      "--color-accent-soft": a.soft,
      "--color-on-accent": "#ffffff",
      "--color-secondary": a.accent,
      "--color-secondary-fill": a.accent,
      "--color-secondary-soft": a.soft,
      "--color-select": DEFAULT_SELECTION,
      "--color-on-select": "#ffffff",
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

  // Text versions (adjusted for readability) and fill versions (exact color).
  const accent = readable(colors.primary, surface);
  const secondary = readable(colors.secondary, surface);
  const fill = colors.primary;
  const onAccent =
    contrast("#ffffff", fill) >= contrast("#111418", fill)
      ? "#ffffff"
      : "#111418";
  const soft = darkCard ? 0.78 : 0.88;
  const select = isHex(colors.selection) ? colors.selection : colors.primary;
  const onSelect = contrast("#ffffff", select) >= contrast("#111418", select) ? "#ffffff" : "#111418";

  return {
    "--color-bg": bg,
    "--color-surface": surface,
    "--color-text": text,
    "--color-text-muted": muted,
    "--color-border": border,
    "--color-accent": accent,
    "--color-accent-fill": fill,
    "--color-accent-soft": mix(colors.primary, surface, soft),
    "--color-on-accent": onAccent,
    "--color-secondary": secondary,
    "--color-secondary-fill": colors.secondary,
    "--color-secondary-soft": mix(colors.secondary, surface, soft),
    "--color-select": select,
    "--color-on-select": onSelect,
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
    !isHex(c.selection) &&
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
    primary: isHex(x.primary) ? x.primary : PRESETS[0].colors.primary,
    secondary: isHex(x.secondary)
      ? x.secondary
      : PRESETS[0].colors.secondary,
    ...(isHex(x.selection) && { selection: x.selection }),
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
  const theme = typeof x.theme === "string" ? x.theme : "default";
  // A chosen preset always uses its current colors, so preset updates
  // (like the official WSU colors for Cougar) reach people who picked it.
  const preset =
    typeof x.theme === "string"
      ? PRESETS.find((p) => p.id === x.theme)
      : undefined;
  return {
    mode,
    ...(x.matchLogo === true && { matchLogo: true }),
    theme,
    colors: preset ? preset.colors : cleanColors(x.colors),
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

/** The theme a new name would replace: one of the user's own first, then a built-in one. */
export function nameConflict(
  name: string,
  saved: SavedTheme[],
): { kind: "saved" | "preset"; id: string; name: string } | null {
  const n = name.trim().toLowerCase();
  const own = saved.find((t) => t.name.toLowerCase() === n);
  if (own) return { kind: "saved", id: own.id, name: own.name };
  const preset = PRESETS.find((p) => p.name.toLowerCase() === n);
  return preset ? { kind: "preset", id: preset.id, name: preset.name } : null;
}

/** Built-in themes not replaced by a saved theme of the same name. */
export function visiblePresets(saved: SavedTheme[]): Preset[] {
  const names = new Set(saved.map((t) => t.name.toLowerCase()));
  return PRESETS.filter((p) => !names.has(p.name.toLowerCase()));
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
