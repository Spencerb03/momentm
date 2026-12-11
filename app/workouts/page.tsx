import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import WorkoutsManager from "@/components/workouts/WorkoutsManager";

export const metadata: Metadata = { title: "Workouts" };

export default function WorkoutsPage() {
  return (
    <div className="stack">
      <PageHeader title="Workouts" description="Log, generate, and review workouts." />

      <WorkoutsManager />

    </div>
  );
}
