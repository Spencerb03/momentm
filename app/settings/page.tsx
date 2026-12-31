import { pushProject } from "@/lib/pushEnvironment";
import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import SettingsView from "@/components/settings/SettingsView";

export const metadata: Metadata = { title: "Settings" };

// Settings: a search bar and three tabs — Customize (appearance, dashboard &
// layout), Preferences (units, tracking & workouts, motivation & motion), and
// Data (CSV import/export, full reset). See components/settings/SettingsView.
// The account and fitness profile live on the Profile page (header icon).
export default function SettingsPage() {
  return (
    <div className="stack">
      <PageHeader title="Settings" description="Personalize how MOMENTM looks and works." />
      <SettingsView pushTest={!!pushProject()} />
      <footer className="muted small">
        {process.env.VERCEL_ENV === "preview" && <strong>Preview · </strong>}
        App Version · <code>{process.env.NEXT_PUBLIC_APP_BUILD?.slice(0, 7) || "local"}</code>
      </footer>
    </div>
  );
}
