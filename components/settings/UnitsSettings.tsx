"use client";
// Settings → Preferences → Units: a measurement-system switch (Imperial /
// Metric sets all five units; mixed shows Custom), each unit on its own, and
// the optional pool length used for swim laps.

import Card from "@/components/Card";
import SegmentedControl from "@/components/ui/SegmentedControl";
import {
  DEFAULT_PREFS,
  HYDRATION_UNITS,
  UNIT_SYSTEMS,
  unitSystem,
  validatePrefsInput,
  type HeightUnit,
  type HydrationUnit,
  type Preferences,
  type UnitSystem,
  type WeightUnit,
} from "@/lib/preferences";
import { DEFAULT_PROFILE } from "@/lib/profile";
import type { Profile } from "@/lib/types";
import { SectionFooter, usePrefsSection, type Units } from "./prefsSection";

type Draft = Pick<Preferences, "weight_unit" | "height_unit" | "hydration_unit"> & Units & { pool: string };

const read = (p: Preferences, u: Units): Draft => ({
  weight_unit: p.weight_unit,
  height_unit: p.height_unit,
  hydration_unit: p.hydration_unit,
  ...u,
  pool: p.pool_length === null ? "" : String(p.pool_length),
});

export default function UnitsSettings() {
  const s = usePrefsSection<Draft>({
    read,
    validate: (d) => validatePrefsInput("30", d.pool),
    write: ({ distance_unit, pool_unit, pool, ...prefs }) => ({
      prefs: { ...prefs, pool_length: pool.trim() === "" ? null : Number(pool) },
      units: { distance_unit, pool_unit },
    }),
  });
  const d = s.value;

  function chooseSystem(sys: UnitSystem) {
    if (sys === "custom") return; // Custom is just the label for mixed units
    s.set(UNIT_SYSTEMS[sys]);
  }

  return (
    <Card id="setting-units-card" title="Units">
      <div className="stack-tight" id="setting-units">
        <SegmentedControl<UnitSystem>
          name="unit-system"
          label="Measurement system"
          value={unitSystem(d)}
          onChange={chooseSystem}
          options={[
            { value: "imperial", label: "Imperial" },
            { value: "metric", label: "Metric" },
            { value: "custom", label: "Custom" },
          ]}
        />
        <p className="muted small">Sets every unit below at once. Change any single unit and this shows Custom.</p>
        <div className="units-grid">
          <SegmentedControl<WeightUnit>
            name="weight-unit"
            label="Weight"
            value={d.weight_unit}
            onChange={(weight_unit) => s.set({ weight_unit })}
            options={[
              { value: "lb", label: "Pounds (lb)" },
              { value: "kg", label: "Kilograms (kg)" },
            ]}
          />
          <SegmentedControl<HeightUnit>
            name="height-unit"
            label="Height"
            value={d.height_unit}
            onChange={(height_unit) => s.set({ height_unit })}
            options={[
              { value: "ft_in", label: "Feet & inches" },
              { value: "cm", label: "Centimeters" },
            ]}
          />
          <SegmentedControl<Profile["distance_unit"]>
            name="distance-unit"
            label="Distance (walk, run, cycle)"
            value={d.distance_unit}
            onChange={(distance_unit) => s.set({ distance_unit })}
            options={[
              { value: "mi", label: "Miles" },
              { value: "km", label: "Kilometers" },
            ]}
          />
          <SegmentedControl<Profile["pool_unit"]>
            name="pool-unit"
            label="Swimming"
            value={d.pool_unit}
            onChange={(pool_unit) => s.set({ pool_unit })}
            options={[
              { value: "yd", label: "Yards" },
              { value: "m", label: "Meters" },
            ]}
          />
          <SegmentedControl<HydrationUnit>
            name="hydration-unit"
            label="Hydration"
            value={d.hydration_unit}
            onChange={(hydration_unit) => s.set({ hydration_unit })}
            options={HYDRATION_UNITS}
          />
          <label className="field" id="setting-pool-length">
            <span>Pool length (optional)</span>
            <div className="input-with-unit">
              <input
                className="input"
                type="number"
                inputMode="decimal"
                min={5}
                max={200}
                placeholder={d.pool_unit === "yd" ? "e.g. 25" : "e.g. 50"}
                value={d.pool}
                onChange={(e) => s.set({ pool: e.target.value })}
              />
              <span className="muted small">{d.pool_unit}</span>
            </div>
            <span className="muted small">Swim workouts get a Laps box that fills in the distance.</span>
          </label>
        </div>
        <p className="muted small">
          Saved weights and heights convert automatically. New workouts and hydration habits start in these units;
          past entries keep theirs.
        </p>
      </div>
      <SectionFooter
        section={s}
        resetQuestion="Reset all units and pool length to the defaults?"
        onReset={() =>
          s.save(
            read(DEFAULT_PREFS, {
              distance_unit: DEFAULT_PROFILE.distance_unit,
              pool_unit: DEFAULT_PROFILE.pool_unit,
            }),
            "Reset to defaults ✓",
          )
        }
      />
    </Card>
  );
}
