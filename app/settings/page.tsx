import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import AppearanceSettings from "@/components/settings/AppearanceSettings";
import LayoutSettings from "@/components/settings/LayoutSettings";
import GeneralSettings from "@/components/settings/GeneralSettings";
import ResetDataCard from "@/components/settings/ResetDataCard";

export const metadata: Metadata = { title: "Settings" };

// Settings: personalize the app (appearance, dashboard & layout, general,
// and a full data reset).
// The account and fitness profile live on the Profile page (header icon).
export default function SettingsPage() {
  return (
    <div className="stack">
      <PageHeader title="Settings" description="Personalize how MOMENTM looks and works." />
      <AppearanceSettings />
      <LayoutSettings />
      <GeneralSettings />
      <ResetDataCard />
    </div>
  );
}
