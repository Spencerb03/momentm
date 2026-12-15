"use client";
// Settings → Preferences → Motivation & motion: motivational messages,
// completion animations, and reduced motion.

import Card from "@/components/Card";
import { DEFAULT_PREFS, type Preferences } from "@/lib/preferences";
import { SectionFooter, usePrefsSection } from "./prefsSection";

type Draft = Pick<Preferences, "show_motivation" | "show_animations" | "reduce_motion">;

const read = (p: Preferences): Draft => ({
  show_motivation: p.show_motivation,
  show_animations: p.show_animations,
  reduce_motion: p.reduce_motion,
});

const OPTIONS: { key: keyof Draft; label: string; id: string }[] = [
  { key: "show_motivation", label: "Show motivational messages", id: "setting-motivation" },
  { key: "show_animations", label: "Show completion animations", id: "setting-animations" },
  { key: "reduce_motion", label: "Reduce motion", id: "setting-reduce-motion" },
];

export default function MotionSettings() {
  const s = usePrefsSection<Draft>({ read, write: (prefs) => ({ prefs }) });

  return (
    <Card id="setting-motion" title="Motivation & motion">
      <div className="stack-tight">
        {OPTIONS.map((o) => (
          <label key={o.key} className="order-check" id={o.id}>
            <input type="checkbox" checked={s.value[o.key]} onChange={(e) => s.set({ [o.key]: e.target.checked })} />
            {o.label}
          </label>
        ))}
        <p className="muted small">
          Reduce motion turns off animations and smooth movement everywhere. MOMENTM also follows your device&apos;s
          reduce-motion setting.
        </p>
      </div>
      <SectionFooter
        section={s}
        resetQuestion="Turn motivational messages and animations back on, and reduce motion off?"
        onReset={() => s.save(read(DEFAULT_PREFS), "Reset to defaults ✓")}
      />
    </Card>
  );
}
