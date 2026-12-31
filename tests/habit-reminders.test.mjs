import test from "node:test";
import assert from "node:assert/strict";
import { habitReminder, patterns, setClocks } from "../lib/habitReminders.ts";
import { cleanAlerts } from "../lib/notifications.ts";

test("default evening summary and per-habit opt-in", () => {
  const a = cleanAlerts({});
  assert.deepEqual(a.rules.habits.times, Array(7).fill("18:00"));
  assert.deepEqual(a.habitExtras, []);
  assert.equal(habitReminder().individual, false);
  assert.equal(habitReminder().summary, true);
  assert.equal(habitReminder().repeats, 0);
});
test("skip weekends, edit one day and reset to a daily schedule", () => {
  const days = setClocks(habitReminder().times, patterns[1], 5, []);
  assert.deepEqual(days.slice(5), [[], []]);
  const monday = setClocks(days, patterns[2], 0, ["08:15", "15:45"]);
  assert.deepEqual(monday[1], ["09:00"]);
  assert.deepEqual(monday[6], []);
  assert.deepEqual(setClocks(monday, patterns[0], 0, ["07:00"]), Array(7).fill(["07:00"]));
});
test("duplicate and invalid slots are removed without inventing follow-ups", () => {
  const r = habitReminder({ times: [["23:00", "23:00", "24:00"], []], follow: -5, repeats: 10 });
  assert.deepEqual(r.times.slice(0, 2), [["23:00"], []]);
  assert.equal(r.repeats, 0);
  assert.deepEqual(cleanAlerts({ habitExtras: ["06:00", "06:00", "25:00"] }).habitExtras, ["06:00"]);
});
