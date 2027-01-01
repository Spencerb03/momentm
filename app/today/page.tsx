import type { Metadata } from "next";
import { DraftLink } from "@/components/drafts/Drafts";
import styles from "@/components/drafts/drafts.module.css";
import {ActiveBanner} from "@/components/workouts/LiveWorkout";
import {PushWarning} from "@/components/settings/PushHealth";
import PageHeader from "@/components/PageHeader";
import TodayHabits from "@/components/today/TodayHabits";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  return (
    <div className="stack">
      <div className={styles.heading}><PageHeader title="Today" description="Your daily dashboard." /><DraftLink /></div>

      <PushWarning/>
      <ActiveBanner/>
      <TodayHabits />
    </div>
  );
}
