"use client";
// Client Component because it reads the current URL (usePathname)
// to highlight the active section.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MAIN_NAV } from "@/lib/navigation";
import { useLayout } from "@/lib/layoutStore";
import Icon from "./Icon";

export default function MainNav({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const pathname = usePathname();
  // Arrows point toward the screen edge the sidebar sits on.
  const right = useLayout().navSide === "right";
  const arrow = collapsed !== right ? "expand" : "collapse";

  return (
    <nav className="main-nav" aria-label="Main">
      {/* Desktop only (hidden on phones by CSS). */}
      <button
        type="button"
        className="nav-toggle"
        onClick={onToggle}
        aria-expanded={!collapsed}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        <Icon name={arrow} size={18} />
      </button>
      <ul>
        {MAIN_NAV.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onNavigate={event => {
                  if (!navigator.onLine && !active) {
                    event.preventDefault();
                    window.dispatchEvent(new Event("momentm:offline"));
                  }
                }}
                className={active ? "nav-link active" : "nav-link"}
                aria-current={active ? "page" : undefined}
                title={collapsed ? item.label : undefined}
              >
                <Icon name={item.icon} />
                <span className="nav-label">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
