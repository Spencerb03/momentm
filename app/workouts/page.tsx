import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import Card from "@/components/Card";
import WorkoutsManager from "@/components/workouts/WorkoutsManager";

export const metadata: Metadata = { title: "Workouts" };

export default function WorkoutsPage() {
  return (
    <div className="stack">
      <PageHeader title="Workouts" description="Log, review, and (soon) generate workouts." />

      <WorkoutsManager />

      <div className="card-grid">
        <Card title="Generate a workout" placeholder>
          <p>Swimming or strength workouts based on duration, focus, and exercises to avoid.</p>
        </Card>
        <Card title="Weekly schedule" placeholder>
          <p>Plan workouts for the week, with optional repeating schedules.</p>
        </Card>
        <Card title="Favorites" placeholder>
          <p>Saved workouts you can reuse or duplicate.</p>
        </Card>
      </div>
    </div>
  );
}
