import type { Metadata } from "next";
import Link from "next/link";
import {Suspense} from "react";
import WorkoutView from "@/components/workouts/WorkoutView";

export const metadata: Metadata = { title: "Workouts" };

export default function WorkoutsPage() {
  return (
    <div className="stack">
      <header className="page-header">
        <div className="workouts-heading">
          <h1>Workouts</h1>
          <Link className="btn" href="/settings#data">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <rect x="3" y="5" width="18" height="16" rx="3" />
              <path d="M7 3v4m10-4v4M3 11h18" />
            </svg>
            Calendar sync
          </Link>
        </div>
        <p>Log, generate, and review workouts.</p>
      </header>

      <Suspense fallback={<p>Loading workouts…</p>}><WorkoutView /></Suspense>

    </div>
  );
}
