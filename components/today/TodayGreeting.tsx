"use client";
// "Good morning, Sam" line on the Today page (name from Profile & Settings).

import { useProfile } from "@/components/ProfileProvider";
import { greeting } from "@/lib/profile";

export default function TodayGreeting() {
  const { profile, loaded } = useProfile();
  if (!loaded) return null;
  return <p className="greeting">{greeting(new Date().getHours(), profile.display_name)}!</p>;
}
