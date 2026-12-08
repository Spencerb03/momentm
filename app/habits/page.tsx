import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import Card from "@/components/Card";

export const metadata: Metadata = { title: "Habits" };

export default function HabitsPage() {
  return (
    <>
      <PageHeader title="Habits" description="Create, organize, and manage your habits." />
      <div className="card-grid">
        <Card title="Your habits" placeholder>
          <p>Active habits grouped by category (exercise, hydration, reading, nutrition, sleep, general, custom).</p>
        </Card>
        <Card title="Create a habit" placeholder>
          <p>Checkbox or numeric habits with goals, units, frequency, and min/max targets.</p>
        </Card>
        <Card title="Archived habits" placeholder>
          <p>Habits you&apos;ve retired, with their history kept intact.</p>
        </Card>
      </div>
    </>
  );
}
