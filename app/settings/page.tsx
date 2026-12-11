import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import Card from "@/components/Card";

export const metadata: Metadata = { title: "Settings" };

// System settings: reserved for future development (nothing here yet).
// Personal preferences (theme, units, fitness profile) live on the Profile page.
export default function SettingsPage() {
  return (
    <div className="stack">
      <PageHeader title="System settings" description="App-wide settings will live here." />
      <Card title="System settings" placeholder />
    </div>
  );
}
