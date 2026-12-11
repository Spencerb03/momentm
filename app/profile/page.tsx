import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import AccountCard from "@/components/auth/AccountCard";
import Link from "next/link";
import Card from "@/components/Card";
import ProfileSettings from "@/components/profile/ProfileSettings";

export const metadata: Metadata = { title: "Profile & Settings" };

// Reached from the profile icon in the header, not from the main navigation.
export default function ProfilePage() {
  return (
    <div className="stack">
      <PageHeader title="Profile & Settings" description="Your account, fitness profile, and preferences." />
      <div className="card-grid">
        <AccountCard />
        <Card title="Appearance">
          <p className="muted small">
            Light/dark mode and themes are in{" "}
            <Link href="/settings" className="link-button">
              Settings
            </Link>
            .
          </p>
        </Card>
      </div>
      <ProfileSettings />
    </div>
  );
}
