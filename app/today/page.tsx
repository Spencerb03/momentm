import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import Card from "@/components/Card";
import TodayHabits from "@/components/today/TodayHabits";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  return (
    <div className="stack">
      <PageHeader title="Today" description="Your daily dashboard." />

      <TodayHabits />

      <div className="card-grid">
        <Card title="Scheduled workout" placeholder>
          <p>Any workout planned for today, with a shortcut to log it.</p>
        </Card>
        <Card title="Active challenge" placeholder>
          <p>Shown only when a challenge is running: day count and today&apos;s requirements.</p>
        </Card>
        <Card title="Daily journal & end-of-day review" placeholder>
          <p>Optional notes, plus a review to confirm habits and finalize the day.</p>
        </Card>
      </div>
    </div>
  );
}
