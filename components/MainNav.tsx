"use client";
// Client Component because it reads the current URL (usePathname)
// to highlight the active section.

import Link from "next/link";
import { useEffect } from "react";
import { swipeTarget } from "@/lib/tabSwipe";
import { usePathname, useRouter } from "next/navigation";
import { MAIN_NAV } from "@/lib/navigation";
import { useLayout } from "@/lib/layoutStore";
import Icon from "./Icon";

function phoneApp() {
  return matchMedia("(display-mode: standalone) and (max-width: 767px)").matches ||
    (innerWidth < 768 && (navigator as Navigator & { standalone?: boolean }).standalone === true);
}

function useTabSwipe(pathname: string) {
  const router = useRouter();
  useEffect(() => {
    const index = MAIN_NAV.findIndex(item => item.href === pathname);
    if (index < 0 || !phoneApp()) return;
    let start: { x: number; y: number; time: number } | undefined;
    const cancel = () => { start = undefined; };
    function begin(event: TouchEvent) {
      cancel();
      const target = event.target;
      if (event.touches.length !== 1 || !(target instanceof Element) ||
          !phoneApp() || (window.visualViewport?.scale ?? 1) !== 1 ||
          document.querySelector("dialog[open], [role=dialog]:not([hidden]), [data-keyboard]") ||
          document.activeElement?.matches("input, textarea, select, [contenteditable=true]") ||
          target.closest("textarea, input, select, button, label, form, [contenteditable=true], [role=slider], .settings-tabs") ||
          !target.closest(".app-content, .main-nav")) return;
      // Let native horizontally scrolling lists handle their own gestures.
      for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
        if (el.scrollWidth > el.clientWidth && /auto|scroll/.test(getComputedStyle(el).overflowX)) return;
      }
      const { clientX: x, clientY: y } = event.touches[0];
      start = { x, y, time: event.timeStamp };
    }
    function move(event: TouchEvent) {
      if (!start) return;
      const finger = event.touches[0];
      if (event.touches.length !== 1 || (Math.abs(finger.clientY-start.y) > 14 &&
          Math.abs(finger.clientY-start.y) > Math.abs(finger.clientX-start.x))) cancel();
    }
    function end(event: TouchEvent) {
      if (!start || event.touches.length || !window.getSelection()?.isCollapsed) return;
      const finger = event.changedTouches[0];
      const next = swipeTarget(index, MAIN_NAV.length, finger.clientX-start.x,
        finger.clientY-start.y, event.timeStamp-start.time, innerWidth);
      cancel();
      if (next === null) return;
      if (!navigator.onLine) window.dispatchEvent(new Event("momentm:offline"));
      else router.replace(MAIN_NAV[next].href);
    }
    document.addEventListener("touchstart", begin, { passive: true });
    document.addEventListener("touchmove", move, { passive: true });
    document.addEventListener("touchend", end, { passive: true });
    document.addEventListener("touchcancel", cancel);
    return () => {
      document.removeEventListener("touchstart", begin);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", cancel);
    };
  }, [pathname, router]);
}

export default function MainNav({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const pathname = usePathname();
  useTabSwipe(pathname);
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
                replace={typeof window !== "undefined" && phoneApp()}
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
