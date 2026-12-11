import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import Card from "@/components/Card";
import WorkoutsManager from "@/components/workouts/WorkoutsManager";

export const metadata: Metadata = { title: "Workouts" };

export default function WorkoutsPage() {
  return (
    <div className="stack">
      <PageHeader title="Workouts" description="Log, generate, and review workouts." />

      <WorkoutsManager />

      <div className="card-grid">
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
