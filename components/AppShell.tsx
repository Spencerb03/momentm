// The frame around every page: top header (brand + profile button),
// main navigation (sidebar on desktop, bottom bar on mobile), and content area.

import Link from "next/link";
import { APP_CREDIT, APP_NAME, APP_TAGLINE, PROFILE_HREF } from "@/lib/navigation";
import MainNav from "./MainNav";
import Icon from "./Icon";

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell">
      <header className="app-header">
        <Link href="/today" className="brand">
          <span className="brand-name">{APP_NAME}</span>
          <span className="brand-tagline">{APP_TAGLINE}</span>
        </Link>
        <Link href={PROFILE_HREF} className="profile-button" aria-label="Profile and settings">
          <Icon name="profile" />
        </Link>
      </header>

      <MainNav />

      <main className="app-content">
        {children}
        <footer className="app-footer">{APP_CREDIT}</footer>
      </main>
    </div>
  );
}
