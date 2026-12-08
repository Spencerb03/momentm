import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import Card from "@/components/Card";

export const metadata: Metadata = { title: "Progress" };

export default function ProgressPage() {
  return (
    <>
      <PageHeader title="Progress" description="Statistics, history, and trends." />
      <div className="card-grid">
        <Card title="Overview" placeholder>
          <p>Daily, weekly, monthly, and all-time completion rates and streaks.</p>
        </Card>
        <Card title="Habit statistics" placeholder>
          <p>Per-habit history and charts.</p>
        </Card>
        <Card title="Workout summary" placeholder>
          <p>Activity totals and personal records.</p>
        </Card>
        <Card title="Weight trend" placeholder>
          <p>Optional weigh-in history.</p>
        </Card>
      </div>
    </>
  );
}
