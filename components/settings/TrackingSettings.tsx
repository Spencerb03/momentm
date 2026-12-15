"use client";
// Settings → Preferences → Tracking & workouts: week start and the defaults
// new workouts start with (each workout can still be changed), and whether
// the generator asks before replacing an edited workout.

import Link from "next/link";
import Card from "@/components/Card";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { DEFAULT_PREFS, validatePrefsInput, type Preferences, type WeekStart } from "@/lib/preferences";
import { RATING_LABELS } from "@/lib/workouts";
import { SectionFooter, usePrefsSection } from "./prefsSection";

type Draft = Pick<Preferences, "week_start" | "default_difficulty" | "confirm_regenerate"> & { duration: string };

const read = (p: Preferences): Draft => ({
  week_start: p.week_start,
  default_difficulty: p.default_difficulty,
  confirm_regenerate: p.confirm_regenerate,
  duration: String(p.default_duration),
});

export default function TrackingSettings() {
  const s = usePrefsSection<Draft>({
    read,
    validate: (d) => validatePrefsInput(d.duration, ""),
    write: ({ duration, ...prefs }) => ({ prefs: { ...prefs, default_duration: Number(duration) } }),
  });
  const d = s.value;

  return (
    <Card id="setting-tracking" title="Tracking & workouts">
      <div className="stack-tight">
        <div id="setting-week-start">
          <SegmentedControl<`${WeekStart}`>
            name="week-start"
            label="Week starts on"
            value={`${d.week_start}`}
            onChange={(v) => s.set({ week_start: v === "0" ? 0 : 1 })}
            options={[
              { value: "0", label: "Sunday" },
              { value: "1", label: "Monday" },
            ]}
          />
        </div>
        <p className="muted small">
          Used everywhere weeks are counted: weekly habits, streaks, charts, the journal, and the schedule.
        </p>

        <div className="field-row" id="setting-workout-defaults">
          <label className="field">
            <span>Default workout duration</span>
            <div className="input-with-unit">
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={1}
                max={600}
                value={d.duration}
                onChange={(e) => s.set({ duration: e.target.value })}
              />
              <span className="muted small">min</span>
            </div>
          </label>
          <label className="field">
            <span>Default intensity</span>
            <select
              className="input"
              value={d.default_difficulty ?? ""}
              onChange={(e) =>
                s.set({ default_difficulty: e.target.value === "" ? null : Number(e.target.value) })
              }
            >
              <option value="">None (rate each workout)</option>
              {RATING_LABELS.difficulty.map((label, i) => (
                <option key={label} value={i + 1}>
                  {i + 1} · {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="order-check" id="setting-confirm-regenerate">
          <input
            type="checkbox"
            checked={d.confirm_regenerate}
            onChange={(e) => s.set({ confirm_regenerate: e.target.checked })}
          />
          Ask before replacing edited workouts
        </label>
        <p className="muted small">
          When you&apos;ve edited a generated workout, Generate again checks with you first so your changes
          aren&apos;t lost. Equipment and experience levels for the workout generator are on your{" "}
          <Link href="/profile" className="link-button">
            Profile
          </Link>
          .
        </p>
      </div>
      <SectionFooter
        section={s}
        resetQuestion="Reset week start, workout defaults and the generator warning to the defaults?"
        onReset={() => s.save(read(DEFAULT_PREFS), "Reset to defaults ✓")}
      />
    </Card>
  );
}
