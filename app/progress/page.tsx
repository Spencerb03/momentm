import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import ProgressDashboard from "@/components/progress/ProgressDashboard";

export const metadata: Metadata = { title: "Progress" };

export default function ProgressPage() {
  return (
    <div className="stack">
      <PageHeader title="Progress" description="Streaks, completion rates, charts, workouts, nutrition, and weight." />

      <ProgressDashboard />
    </div>
  );
}
