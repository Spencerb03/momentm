import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import Card from "@/components/Card";

export const metadata: Metadata = { title: "Workouts" };

export default function WorkoutsPage() {
  return (
    <>
      <PageHeader title="Workouts" description="Generate, schedule, log, and review workouts." />
      <div className="card-grid">
        <Card title="Generate a workout" placeholder>
          <p>Swimming or strength workouts based on duration, focus, and exercises to avoid.</p>
        </Card>
        <Card title="Log an activity" placeholder>
          <p>Manually record swims, walks, runs, rides, and strength sessions.</p>
        </Card>
        <Card title="Weekly schedule" placeholder>
          <p>Plan workouts for the week, with optional repeating schedules.</p>
        </Card>
        <Card title="Favorites & history" placeholder>
          <p>Saved workouts and past sessions, with ratings and duplication.</p>
        </Card>
      </div>
    </>
  );
}
