import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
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
    </div>
  );
}
