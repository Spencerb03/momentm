import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import Card from "@/components/Card";
import ProgressDashboard from "@/components/progress/ProgressDashboard";

export const metadata: Metadata = { title: "Progress" };

export default function ProgressPage() {
  return (
    <div className="stack">
      <PageHeader title="Progress" description="Streaks, completion rates, and workout totals." />

      <ProgressDashboard />

      <div className="card-grid">
        <Card title="Charts & calendar" placeholder>
          <p>Habit history over time and a monthly calendar view.</p>
        </Card>
        <Card title="Weight trend" placeholder>
          <p>Optional weigh-in history.</p>
        </Card>
      </div>
    </div>
  );
}
