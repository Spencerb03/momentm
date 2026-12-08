import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import Card from "@/components/Card";

export const metadata: Metadata = { title: "Challenge" };

export default function ChallengePage() {
  return (
    <>
      <PageHeader
        title="Challenge"
        description="Optional structured challenges. Your habits work fine without one."
      />
      <div className="card-grid">
        <Card title="Current challenge" placeholder>
          <p>Day counter, today&apos;s requirements, pauses, exemptions, and cheat days.</p>
        </Card>
        <Card title="Start a challenge" placeholder>
          <p>Preset challenges (75 Hard / Medium / Soft-style) or fully custom requirements.</p>
        </Card>
        <Card title="Challenge history" placeholder>
          <p>Past challenges and their results.</p>
        </Card>
      </div>
    </>
  );
}
