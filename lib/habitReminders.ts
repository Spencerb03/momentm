export const patterns = ["Every day", "Weekdays & weekends", "Custom by day"] as const;
export type HabitReminder = {
  summary: boolean;
  individual: boolean;
  pattern: (typeof patterns)[number];
  times: string[][];
  follow: number;
  repeats: number;
  pace: boolean;
  extra: string;
  group: "Default" | "Together" | "Separate";
  independent: boolean;
};
export function validClock(v: unknown): v is string {
  return typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}
export function clockList(v: unknown): string[] {
  return Array.isArray(v) ? Array.from(new Set(v.filter(validClock))) : [];
}
export function habitReminder(v?: Partial<HabitReminder> | null): HabitReminder {
  return {
    summary: v?.summary !== false,
    individual: v?.individual === true,
    pattern: v?.pattern && patterns.includes(v.pattern) ? v.pattern : patterns[0],
    times: Array.from({ length: 7 }, (_, i) => clockList(v?.times?.[i] ?? ["09:00"])),
    follow: v?.follow && [5, 10, 15, 30, 60, 90, 120, 180].includes(v.follow) ? v.follow : 30,
    repeats: v?.repeats && [1, 2, 3, 4, 5].includes(v.repeats) ? v.repeats : 0,
    pace: v?.pace === true,
    extra: validClock(v?.extra) ? v.extra : "17:00",
    group: v?.group === "Together" || v?.group === "Separate" ? v.group : "Default",
    independent: v?.independent === true,
  };
}
export function setClocks(times: string[][], pattern: HabitReminder["pattern"], index: number, values: string[]) {
  return times.map((t, i) =>
    pattern === patterns[0] || (pattern === patterns[1] ? i < 5 === index < 5 : i === index) ? values : t,
  );
}
