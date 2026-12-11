import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import TodayHabits from "@/components/today/TodayHabits";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  return (
    <div className="stack">
      <PageHeader title="Today" description="Your daily dashboard." />

      <TodayHabits />
    </div>
  );
}
