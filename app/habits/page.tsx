import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import HabitsManager from "@/components/habits/HabitsManager";

export const metadata: Metadata = { title: "Habits" };

export default function HabitsPage() {
  return (
    <>
      <PageHeader title="Habits" description="Create, organize, and manage your habits." />
      <HabitsManager />
    </>
  );
}
