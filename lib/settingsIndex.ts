// The Settings page's tabs and the list the settings search looks through
// (no React, so it's easy to test). Each entry points at an element id on
// the Settings page; picking a result opens its tab and scrolls to it.

export type SettingsTab = "customize" | "preferences" | "notifications" | "data";

export const SETTINGS_TABS: { id: SettingsTab; label: string; hint: string }[] = [
  { id: "customize", label: "Customize", hint: "Theme, colors, and the Today page" },
  { id: "preferences", label: "Preferences", hint: "Units, weeks, workout defaults, motion" },
  { id: "notifications", label: "Notifications", hint: "Account preferences and registered devices" },
  { id: "data", label: "Data", hint: "Import, export, calendar sync, and reset" },
];

export type SettingEntry = {
  label: string;
  tab: SettingsTab;
  /** Element id on the Settings page. */
  target: string;
  /** Extra words people might search for. */
  keywords?: string;
};

export const SETTINGS_INDEX: SettingEntry[] = [
  { label: "Notification settings", tab: "notifications", target: "setting-notifications", keywords: "alerts permission push reminders unfinished draft summary test devices badges tone snooze notifications schedule" },
  // Customize
  { label: "Light / dark mode", tab: "customize", target: "setting-appearance", keywords: "appearance mode system night theme" },
  { label: "Theme", tab: "customize", target: "setting-appearance", keywords: "preset cougar wsu crimson evergreen ocean sunset midnight minimal default look" },
  { label: "Primary color", tab: "customize", target: "setting-appearance", keywords: "accent buttons links colour" },
  { label: "Secondary color", tab: "customize", target: "setting-appearance", keywords: "progress bars badges highlights colour" },
  { label: "Background and card colors", tab: "customize", target: "setting-appearance", keywords: "advanced surface colour" },
  { label: "Save a custom theme", tab: "customize", target: "setting-appearance", keywords: "my theme saved colors" },
  { label: "End-of-day review", tab:"customize", target:"setting-layout", keywords:"evening highlight time check-in dashboard" },
  { label: "Today page sections", tab: "customize", target: "setting-layout", keywords: "dashboard layout show hide order cards" },
  { label: "Habit order", tab: "customize", target: "setting-layout", keywords: "sort arrange dashboard" },
  { label: "Compact layout", tab: "customize", target: "setting-layout", keywords: "density spacing comfortable" },
  { label: "Sidebar side", tab: "customize", target: "setting-nav-position", keywords: "navigation menu tabs left right move" },
  { label: "Phone tab bar position", tab: "customize", target: "setting-nav-position", keywords: "navigation menu tabs top bottom mobile move" },
  { label: "Completed habits", tab: "customize", target: "setting-layout", keywords: "done bottom hide move" },
  // Preferences
  { label: "Nutrition goals", tab: "preferences", target: "setting-nutrition", keywords: "food calories macros protein carbs fat" },
  { label: "Measurement system", tab: "preferences", target: "setting-units", keywords: "imperial metric units" },
  { label: "Weight unit", tab: "preferences", target: "setting-units", keywords: "pounds lb kilograms kg" },
  { label: "Height unit", tab: "preferences", target: "setting-units", keywords: "feet inches centimeters cm" },
  { label: "Distance unit", tab: "preferences", target: "setting-units", keywords: "miles kilometers walk run cycle km mi" },
  { label: "Swimming unit", tab: "preferences", target: "setting-units", keywords: "yards meters pool" },
  { label: "Hydration unit", tab: "preferences", target: "setting-units", keywords: "water ounces oz ml liters cups" },
  { label: "Pool length", tab: "preferences", target: "setting-pool-length", keywords: "swim laps" },
  { label: "Week starts on", tab: "preferences", target: "setting-week-start", keywords: "sunday monday calendar" },
  { label: "Default workout duration", tab: "preferences", target: "setting-workout-defaults", keywords: "minutes length time" },
  { label: "Default intensity", tab: "preferences", target: "setting-workout-defaults", keywords: "difficulty workout" },
  { label: "Ask before replacing edited workouts", tab: "preferences", target: "setting-confirm-regenerate", keywords: "generator generate again warning confirm edit" },
  { label: "Motivational messages", tab: "preferences", target: "setting-motivation", keywords: "quotes encouragement greeting" },
  { label: "Completion animations", tab: "preferences", target: "setting-animations", keywords: "celebrate effects" },
  { label: "Reduce motion", tab: "preferences", target: "setting-reduce-motion", keywords: "accessibility animation" },
  // Data
  { label: "Drafts", tab: "data", target: "setting-drafts", keywords: "autosave unfinished resume restore" },
  { label: "Import CSV", tab: "data", target: "setting-import-export", keywords: "upload backlog spreadsheet excel sheets habits workouts weigh-ins weight journal mood past" },
  { label: "Export CSV", tab: "data", target: "setting-import-export", keywords: "download backup spreadsheet" },
  { label: "Calendar sync", tab: "data", target: "setting-calendar", keywords: "phone iphone google apple ical ics subscribe schedule planned workouts link" },
  { label: "Reset all data", tab: "data", target: "setting-reset", keywords: "erase delete clear start over wipe" },
];

/** Entries whose label, keywords, or tab name contain every typed word. */
export function searchSettings(query: string, limit = 8): SettingEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const scored = SETTINGS_INDEX.map((e) => {
    const label = e.label.toLowerCase();
    const tab = SETTINGS_TABS.find((t) => t.id === e.tab)!.label.toLowerCase();
    const text = `${label} ${e.keywords ?? ""} ${tab}`;
    if (!words.every((w) => text.includes(w))) return null;
    // Label matches first, then label-starts-with.
    const score = (label.startsWith(words[0]) ? 0 : 2) + (words.every((w) => label.includes(w)) ? 0 : 1);
    return { e, score };
  }).filter((x): x is { e: SettingEntry; score: number } => x !== null);
  return scored.sort((a, b) => a.score - b.score).slice(0, limit).map((x) => x.e);
}

export const tabLabel = (id: SettingsTab) => SETTINGS_TABS.find((t) => t.id === id)!.label;
