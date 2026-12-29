// Single source of truth for the app's main navigation.
// Both the desktop sidebar and the mobile bottom bar read from this list,
// so adding/renaming a section only happens here.

export type NavIconName = "today" | "habits" | "workouts" | "nutrition" | "challenge" | "progress" | "settings";

export type NavItem = {
  label: string;
  href: string;
  icon: NavIconName;
};

export const MAIN_NAV: NavItem[] = [
  { label: "Today", href: "/today", icon: "today" },
  { label: "Habits", href: "/habits", icon: "habits" },
  { label: "Workouts", href: "/workouts", icon: "workouts" },
  { label: "Nutrition", href: "/nutrition", icon: "nutrition" },
  { label: "Challenge", href: "/challenge", icon: "challenge" },
  { label: "Progress", href: "/progress", icon: "progress" },
  { label: "Settings", href: "/settings", icon: "settings" },
];

export const PROFILE_HREF = "/profile";

export const APP_NAME = "MOMENTM";
export const APP_TAGLINE = "Build momentum. Every day.";
