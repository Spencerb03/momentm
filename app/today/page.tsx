import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import Card from "@/components/Card";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  return (
    <>
      <PageHeader title="Today" description="Your daily dashboard." />
      <div className="card-grid">
        <Card title="Today's habits" placeholder>
          <p>Habits due today, with quick check-off and amount logging.</p>
        </Card>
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
    </>
  );
}
