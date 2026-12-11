import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import Card from "@/components/Card";
import ChallengeManager from "@/components/challenge/ChallengeManager";

export const metadata: Metadata = { title: "Challenge" };

export default function ChallengePage() {
  return (
    <div className="stack">
      <PageHeader
        title="Challenge"
        description="Optional structured challenges. Your habits work fine without one."
      />
      <ChallengeManager />
      <div className="card-grid">
        <Card title="Pause & exemptions" placeholder>
          <p>Pause a challenge (the day counter stops) or excuse a single requirement for a day.</p>
        </Card>
      </div>
    </div>
  );
}
