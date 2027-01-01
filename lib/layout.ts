// Dashboard & layout preferences: which Today sections show and in what
// order, habit order, density, where completed habits go, and the landing
// page, and where the main navigation sits (sidebar left/right on larger
// screens, bar at the bottom/top on phones). Pure functions (no DOM, no
// database) so they're easy to test.
//
// Rules:
// - Daily habits always show; the other sections can be hidden.
// - Sections or habits missing from the saved order (e.g. a new habit)
//   go after the saved ones, except the quick food log starts at the top.
// - "Move to bottom" keeps the chosen order within the unfinished and the
//   finished groups.

export type SectionId = "water" | "nutrition" | "habits" | "workouts" | "challenge" | "journal";
export type Density = "comfortable" | "compact";
export type CompletedPlacement = "stay" | "bottom";
export type NavSide = "left" | "right"; // sidebar on tablets/computers
export type PhoneBar = "bottom" | "top"; // tab bar on phones
export type LandingPage =
  "/today" | "/habits" | "/workouts" | "/challenge" | "/progress";

export type LayoutSettings = {
  sections: { id: SectionId; visible: boolean }[];
  reviewTime: string;
  showReview: boolean; // end-of-day review button (top of Today)
  habitOrder: string[]; // habit ids
  density: Density;
  completed: CompletedPlacement;
  landing: LandingPage;
  navSide: NavSide;
  phoneBar: PhoneBar;
};

export const SECTIONS: { id: SectionId; label: string; optional: boolean }[] = [
  { id: "nutrition", label: "Quick food log", optional: true },
  { id: "water", label: "Water tracker", optional: true },
  { id: "habits", label: "Habits checklist", optional: false },
  { id: "workouts", label: "Scheduled workouts", optional: true },
  { id: "challenge", label: "Challenge progress", optional: true },
  { id: "journal", label: "Daily journal", optional: true },
];

export const LANDING_PAGES: { value: LandingPage; label: string }[] = [
  { value: "/today", label: "Today" },
  { value: "/habits", label: "Habits" },
  { value: "/workouts", label: "Workouts" },
  { value: "/challenge", label: "Challenge" },
  { value: "/progress", label: "Progress" },
];

export const DEFAULT_LAYOUT: LayoutSettings = {
  sections: SECTIONS.map((s) => ({ id: s.id, visible: true })),
  reviewTime: "21:00",
  showReview: true,
  habitOrder: [],
  density: "comfortable",
  completed: "stay",
  landing: "/today",
  navSide: "left",
  phoneBar: "bottom",
};

/** Anything read from storage → valid settings (bad parts fall back to defaults). */
export function cleanLayout(raw: unknown): LayoutSettings {
  const x = (raw ?? {}) as Partial<LayoutSettings>;
  const known = new Set(SECTIONS.map((s) => s.id));
  const seen = new Set<SectionId>();
  const sections: LayoutSettings["sections"] = [];
  for (const s of Array.isArray(x.sections) ? x.sections : []) {
    if (!s || !known.has(s.id) || seen.has(s.id)) continue;
    seen.add(s.id);
    // Daily habits can't be hidden.
    sections.push({
      id: s.id,
      visible: s.id === "habits" ? true : s.visible !== false,
    });
  }
  // Put the meal shortcut near the date picker until the user moves it.
  if (!seen.has("nutrition")) sections.unshift({ id: "nutrition", visible: true });
  if (!seen.has("water")) sections.splice(sections.findIndex(s=>s.id==="nutrition")+1,0,{id:"water",visible:true});
  for (const s of SECTIONS)
    if (s.id !== "water" && s.id !== "nutrition" && !seen.has(s.id)) sections.push({ id: s.id, visible: true });

  return {
    sections,
    reviewTime: typeof x.reviewTime==="string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x.reviewTime) ? x.reviewTime : "21:00",
    showReview: x.showReview !== false,
    habitOrder: Array.isArray(x.habitOrder)
      ? [
          ...new Set(
            x.habitOrder.filter((id): id is string => typeof id === "string"),
          ),
        ]
      : [],
    density: x.density === "compact" ? "compact" : "comfortable",
    completed: x.completed === "bottom" ? "bottom" : "stay",
    landing: LANDING_PAGES.some((p) => p.value === x.landing)
      ? (x.landing as LandingPage)
      : "/today",
    navSide: x.navSide === "right" ? "right" : "left",
    phoneBar: x.phoneBar === "top" ? "top" : "bottom",
  };
}

/** Moves item `index` up (-1) or down (+1); out of range does nothing. */
export function move<T>(list: T[], index: number, dir: -1 | 1): T[] {
  const to = index + dir;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length)
    return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** Habits in the saved order (unknown ones after, as given). */
export function orderHabits<T extends { id: string }>(
  habits: T[],
  order: string[],
): T[] {
  const rank = new Map(order.map((id, i) => [id, i]));
  return habits
    .map((h, i) => ({ h, i, r: rank.get(h.id) ?? order.length + i }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.h);
}

/** Habit order, then (optionally) finished habits moved after unfinished ones. */
export function arrangeHabits<T extends { id: string }>(
  habits: T[],
  layout: Pick<LayoutSettings, "habitOrder" | "completed">,
  isDone: (h: T) => boolean,
): T[] {
  const ordered = orderHabits(habits, layout.habitOrder);
  if (layout.completed === "stay") return ordered;
  return [
    ...ordered.filter((h) => !isDone(h)),
    ...ordered.filter((h) => isDone(h)),
  ];
}

/** The id list to save after reordering what's shown (keeps ids of hidden/archived habits). */
export function saveOrder(shownIds: string[], previous: string[]): string[] {
  const shown = new Set(shownIds);
  return [...shownIds, ...previous.filter((id) => !shown.has(id))];
}

export const LAYOUT_KEY = "momentm.layout"; // this device's cached copy

/** Runs in <head> before the page paints: density and nav position without a flash. */
export const LAYOUT_SCRIPT = `try{var l=JSON.parse(localStorage.getItem("${LAYOUT_KEY}")||"{}"),h=document.documentElement;if(l.density==="compact")h.setAttribute("data-density","compact");if(l.navSide==="right")h.setAttribute("data-nav-side","right");if(l.phoneBar==="top")h.setAttribute("data-phone-bar","top")}catch(e){}`;
