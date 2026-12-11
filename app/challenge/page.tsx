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
        <Card title="Exemptions" placeholder>
          <p>Excuse a single requirement for a day (e.g. no outdoor workout during a storm).</p>
        </Card>
      </div>
    </div>
  );
}
