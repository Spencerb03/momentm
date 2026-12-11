"use client";
// Appearance: System / Light / Dark. Saved on this device only.

import { useState } from "react";
import Card from "@/components/Card";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { getTheme, setTheme, type ThemeChoice } from "@/lib/theme";

export default function AppearanceCard() {
  const [choice, setChoice] = useState<ThemeChoice>(getTheme);

  return (
    <Card title="Appearance">
      <SegmentedControl<ThemeChoice>
        name="theme"
        label="Theme"
        value={choice}
        onChange={(v) => {
          setChoice(v);
          setTheme(v);
        }}
        options={[
          { value: "system", label: "System" },
          { value: "light", label: "Light" },
          { value: "dark", label: "Dark" },
        ]}
      />
      <p className="muted small">
        System follows your device&apos;s light/dark setting. Saved on this device.
      </p>
    </Card>
  );
}
