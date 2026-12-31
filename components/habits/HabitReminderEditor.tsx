import { habitReminder, patterns, setClocks, type HabitReminder } from "@/lib/habitReminders";
import { days } from "@/lib/notifications";
import type { HabitInput } from "@/lib/types";
import { usePrefs } from "@/lib/prefsStore";
import Link from "next/link";

export function ClockList({
  title,
  values,
  change,
}: {
  title: string;
  values: string[];
  change: (v: string[]) => void;
}) {
  let next = "";
  for (let i = 0; i < 1440; i++) {
    const m = (540 + Math.floor(i / 24) + (i % 24) * 60) % 1440;
    const candidate = String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
    if (!values.includes(candidate)) {
      next = candidate;
      break;
    }
  }
  return (
    <div className="stack-tight">
      <strong>{title}</strong>
      {values.map((time, i) => (
        <div className="row-actions" key={i}>
          <input
            type="time"
            className="input"
            style={{ maxWidth: "10rem", minWidth: 0 }}
            aria-label={title + " reminder " + (i + 1)}
            value={time}
            onChange={(e) => {
              const t = e.target.value;
              if (t) change(values.map((x, j) => (i === j ? t : x)));
            }}
          />
          <button type="button" className="btn btn-small" onClick={() => change(values.filter((_, j) => i !== j))}>
            Remove
          </button>
        </div>
      ))}
      {next && (
        <button type="button" className="btn btn-small" onClick={() => change([...values, next])}>
          + Add reminder
        </button>
      )}
    </div>
  );
}
export default function HabitReminderEditor({
  habit,
  update,
  test,
  setTest,
}: {
  habit: HabitInput;
  update: (p: Partial<HabitInput>) => void;
  test: boolean;
  setTest: (b: boolean) => void;
}) {
  const a = usePrefs().notifications;
  const r = habitReminder(habit.reminders);
  const edit = (p: Partial<HabitReminder>) => update({ reminders: { ...r, ...p } });
  const weekly = habit.frequency === "weekly";
  const enabled = a?.enabled && a.zone && a.rules.habits.enabled;
  return (
    <details>
      <summary>
        Reminders ·{" "}
        {habit.goal_direction === "at_most"
          ? "Off for limits"
          : r.individual
            ? "Custom"
            : r.summary
              ? "Summary"
              : "Off"}
      </summary>
      {habit.goal_direction === "at_most" ? (
        <p>Maximum-limit habits don’t send reminders.</p>
      ) : (
        <div className="stack">
          <small>
            {enabled
              ? "Delivery follows your account’s habit settings."
              : "Enable and save Habits to receive alerts."}{" "}
            <Link href="/settings#notifications">Notification settings</Link>
          </small>
          <label>
            <input type="checkbox" checked={r.summary} onChange={(e) => edit({ summary: e.target.checked })} />{" "}
            Include in incomplete habit summaries
          </label>
          <label>
            <input
              type="checkbox"
              checked={r.individual}
              onChange={(e) => edit({ individual: e.target.checked })}
            />{" "}
            Individual reminders
          </label>
          {r.individual && (
            <>
              {a?.habits === "Summary only" && <small>Your account is set to summary only.</small>}
              <label className="field">
                Schedule
                <select
                  className="input"
                  value={r.pattern}
                  onChange={(e) => {
                    const pattern = patterns[e.target.selectedIndex];
                    edit({
                      pattern,
                      times: r.times.map((v, i) =>
                        pattern === patterns[0]
                          ? r.times[0]
                          : pattern === patterns[1]
                            ? r.times[i < 5 ? 0 : 5]
                            : v,
                      ),
                    });
                  }}
                >
                  {patterns.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              <small>
                Remove all times from a day to skip it.
                {weekly ? " Alerts stop when you reach your weekly goal." : ""}
              </small>
              {days.map((day, i) =>
                (r.pattern === patterns[0] && i > 0) ||
                (r.pattern === patterns[1] && i !== 0 && i !== 5) ? null : (
                  <ClockList
                    key={day}
                    title={
                      r.pattern === patterns[0]
                        ? "Every day"
                        : r.pattern === patterns[1]
                          ? i === 0
                            ? "Weekdays"
                            : "Weekends"
                          : day
                    }
                    values={r.times[i]}
                    change={(values) => edit({ times: setClocks(r.times, r.pattern, i, values) })}
                  />
                ),
              )}
              <label className="field">
                Follow-ups per reminder
                <select
                  className="input"
                  value={r.repeats}
                  onChange={(e) => edit({ repeats: Number(e.target.value) })}
                >
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <option value={n} key={n}>
                      {n || "Off"}
                    </option>
                  ))}
                </select>
              </label>
              {r.repeats > 0 && (
                <label className="field">
                  Delay between follow-ups
                  <select
                    className="input"
                    value={r.follow}
                    onChange={(e) => edit({ follow: Number(e.target.value) })}
                  >
                    {[5, 10, 15, 30, 60, 90, 120, 180].map((n) => (
                      <option value={n} key={n}>
                        {n} minutes
                      </option>
                    ))}
                  </select>
                  <small>Stops at completion or midnight.</small>
                </label>
              )}
              {weekly && (
                <>
                  <label>
                    <input type="checkbox" checked={r.pace} onChange={(e) => edit({ pace: e.target.checked })} />{" "}
                    Extra reminder when behind weekly pace
                  </label>
                  {r.pace && (
                    <label className="field">
                      Extra time on scheduled days
                      <input
                        className="input"
                        type="time"
                        value={r.extra}
                        onChange={(e) => e.target.value && edit({ extra: e.target.value })}
                      />
                    </label>
                  )}
                </>
              )}
            </>
          )}
          <label className="field">
            Group nearby alerts
            <select
              className="input"
              value={r.group}
              onChange={(e) => edit({ group: e.target.value as HabitReminder["group"] })}
            >
              <option value="Default">Use account setting</option>
              <option value="Together">Group together</option>
              <option value="Separate">Keep separate</option>
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={r.independent}
              onChange={(e) => edit({ independent: e.target.checked })}
            />{" "}
            Still remind me near a related workout or challenge alert
          </label>
          <details>
            <summary>Quick reminder test</summary>
            <label>
              <input type="checkbox" checked={test} onChange={(e) => setTest(e.target.checked)} /> Test after
              saving
            </label>
            <p className="small">
              Use an incomplete habit. Expect a reminder in about 2 minutes and a follow-up 3 minutes later unless
              you finish or snooze. This one-time test leaves your schedule unchanged. Enable Habits and allow
              individual alerts first.
            </p>
          </details>
        </div>
      )}
    </details>
  );
}
