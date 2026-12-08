"use client";
// Client Component because it reads the current URL (usePathname)
// to highlight the active section.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MAIN_NAV } from "@/lib/navigation";
import Icon from "./Icon";

export default function MainNav() {
  const pathname = usePathname();

  return (
    <nav className="main-nav" aria-label="Main">
      <ul>
        {MAIN_NAV.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={active ? "nav-link active" : "nav-link"}
                aria-current={active ? "page" : undefined}
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
