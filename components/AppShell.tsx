"use client";
import {AwardsProvider,TrophyLink} from "./Awards";
import { DraftProvider } from "./drafts/Drafts";
import {ActiveBanner} from "./workouts/LiveWorkout";
import {PushHealthProvider} from "./settings/PushHealth";
import BrandMark from "@/components/BrandMark";
// The frame around every page: top header (brand + profile button),
// main navigation (sidebar on desktop, tab bar on mobile; which side/edge is a
// layout setting), and content area.
// On desktop the sidebar can be collapsed to icons; the choice is remembered
// in this browser (localStorage).

import Link from "next/link";
import { useState } from "react";
import {
  APP_NAME,
  APP_TAGLINE,
  PROFILE_HREF,
} from "@/lib/navigation";
import MainNav from "./MainNav";
import AppStatus from "./AppStatus";
import NotificationCenter from "./settings/NotificationCenter";
import Icon from "./Icon";
import { ProfileProvider } from "./ProfileProvider";
import { NutritionProvider } from "./NutritionProvider";
import ThemeSync from "./ThemeSync";

const STORAGE_KEY = "momentm.navCollapsed";

export default function AppShell({ children }: { children: React.ReactNode }) {
  // AppShell only renders in the browser (after sign-in is checked), so
  // reading localStorage here is safe.
  const [collapsed, setCollapsed] = useState(
    () =>
      typeof window !== "undefined" &&
      localStorage.getItem(STORAGE_KEY) === "1",
  );

  function toggle() {
    setCollapsed((c) => {
      localStorage.setItem(STORAGE_KEY, c ? "0" : "1");
      return !c;
    });
  }

  return (
    <ProfileProvider>
      <ThemeSync />
      <NutritionProvider><AwardsProvider>
      <div className={collapsed ? "app-shell nav-collapsed" : "app-shell"}>
        <header className="app-header">
          <Link href="/" className="brand">
            <span className="brand-name"><BrandMark />{APP_NAME}</span>
            <span className="brand-tagline">{APP_TAGLINE}</span>
          </Link>
          <AppStatus />
          <NotificationCenter />
          <TrophyLink/>
          <Link
            href={PROFILE_HREF}
            className="profile-button"
            aria-label="Profile"
          >
            <Icon name="profile" />
          </Link>
        </header>

        <MainNav collapsed={collapsed} onToggle={toggle} />

        <main className="app-content">
          <PushHealthProvider><DraftProvider><ActiveBanner floating/>{children}</DraftProvider></PushHealthProvider>
        </main>
      </div>
      </AwardsProvider></NutritionProvider>
    </ProfileProvider>
  );
}
