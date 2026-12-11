import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import AccountCard from "@/components/auth/AccountCard";
import ProfileSettings from "@/components/profile/ProfileSettings";

export const metadata: Metadata = { title: "Profile" };

// Reached from the profile icon in the header, not from the main navigation.
// App-wide settings (appearance, layout, units, ...) live on /settings.
export default function ProfilePage() {
  return (
    <div className="stack">
      <PageHeader title="Profile" description="Your account, body stats, and fitness profile." />
      <AccountCard />
      <ProfileSettings />
    </div>
  );
}
