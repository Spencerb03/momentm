import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import Card from "@/components/Card";
import AccountCard from "@/components/auth/AccountCard";

export const metadata: Metadata = { title: "Profile & Settings" };

// Reached from the profile icon in the header, not from the main navigation.
export default function ProfilePage() {
  return (
    <>
      <PageHeader title="Profile & Settings" description="Your account, fitness profile, and preferences." />
      <div className="card-grid">
        <AccountCard />
        <Card title="Fitness profile" placeholder>
          <p>Height, weight, experience levels per activity, and available equipment.</p>
        </Card>
        <Card title="Preferences" placeholder>
          <p>Units (imperial/metric) and light/dark appearance.</p>
        </Card>
      </div>
    </>
  );
}
