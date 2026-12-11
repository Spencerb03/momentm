"use client";
// "Good morning, Sam" line on the Today page (name from Profile), plus the
// day's motivational line unless it's turned off in Settings → General.
// With no name set, a small "Add your name" link goes to the Profile field.

import Link from "next/link";
import { useProfile } from "@/components/ProfileProvider";
import { todayKey } from "@/lib/dates";
import { messageFor } from "@/lib/preferences";
import { usePrefs } from "@/lib/prefsStore";
import { greeting } from "@/lib/profile";

export default function TodayGreeting() {
  const { profile, loaded } = useProfile();
  const { show_motivation } = usePrefs();
  if (!loaded) return null;
  return (
    <div>
      <p className="greeting">
        {greeting(new Date().getHours(), profile.display_name)}!
        {!profile.display_name?.trim() && (
          <Link href="/profile#display-name" className="greeting-add-name">
            Add your name
          </Link>
        )}
      </p>
      {show_motivation && (
        <p className="motivation">{messageFor(todayKey())}</p>
      )}
    </div>
  );
}
