"use client";
// Settings page body: a search bar and four tabs (Customize, Preferences, Notifications,
// Data). All tabs stay mounted (just hidden), so unsaved edits survive
// switching tabs and search can scroll to any setting.
// Search: type → matching settings; pick one → its tab opens, the page
// scrolls to it, and it's briefly highlighted. Arrow keys + Enter work too.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { DraftLink } from "../drafts/Drafts";
import AppearanceSettings from "./AppearanceSettings";
import LayoutSettings from "./LayoutSettings";
import UnitsSettings from "./UnitsSettings";
import TrackingSettings from "./TrackingSettings";
import NotificationSettings from "./NotificationSettings";
import MotionSettings from "./MotionSettings";
import ImportExportCard from "./ImportExportCard";
import CalendarSyncCard from "./CalendarSyncCard";
import ResetDataCard from "./ResetDataCard";
import { SETTINGS_TABS, searchSettings, tabLabel, type SettingEntry, type SettingsTab } from "@/lib/settingsIndex";
import { usePrefs } from "@/lib/prefsStore";

const isTab = (s: string): s is SettingsTab => SETTINGS_TABS.some((t) => t.id === s);

export default function SettingsView({pushTest}: {pushTest:boolean}) {
  const [tab, setTab] = useState<SettingsTab>("customize");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const reduceMotion = usePrefs().reduce_motion;
  const flashTimer = useRef<number | undefined>(undefined);

  // Open the tab named in the address (#data), e.g. after a refresh.
  useEffect(() => {
    const h = location.hash.slice(1);
    if (isTab(h)) setTab(h); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);

  function openTab(t: SettingsTab) {
    setTab(t);
    history.replaceState(null, "", `#${t}`);
  }

  const results = searchSettings(query);

  function go(entry: SettingEntry) {
    openTab(entry.tab);
    setQuery("");
    // Wait a frame so the tab is visible before scrolling.
    requestAnimationFrame(() => {
      const el = document.getElementById(entry.target);
      if (!el) return;
      const smooth = !reduceMotion && !matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "center" });
      el.classList.remove("setting-flash");
      void el.offsetWidth; // restart the highlight if it's already running
      el.classList.add("setting-flash");
      window.clearTimeout(flashTimer.current);
      flashTimer.current = window.setTimeout(() => el.classList.remove("setting-flash"), 1800);
      el.querySelector<HTMLElement>("input, select, button, summary")?.focus({ preventScroll: true });
    });
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && results.length) {
      e.preventDefault();
      setActive((a) => (a + 1) % results.length);
    } else if (e.key === "ArrowUp" && results.length) {
      e.preventDefault();
      setActive((a) => (a - 1 + results.length) % results.length);
    } else if (e.key === "Enter" && results[active]) {
      e.preventDefault();
      go(results[active]);
    } else if (e.key === "Escape") setQuery("");
  }

  const showList = query.trim() !== "";

  return (
    <div className="stack">
      <div className="settings-search">
        <input
          type="search"
          className="input"
          placeholder="Search settings…"
          aria-label="Search settings"
          role="combobox"
          aria-expanded={showList}
          aria-controls="settings-search-results"
          aria-activedescendant={showList && results[active] ? `settings-result-${active}` : undefined}
          aria-autocomplete="list"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKey}
        />
        {showList && (
          <ul className="settings-results" id="settings-search-results" role="listbox" aria-label="Matching settings">
            {results.length === 0 ? (
              <li className="settings-result-empty muted small">No settings match “{query.trim()}”.</li>
            ) : (
              results.map((r, i) => (
                <li
                  key={r.label}
                  id={`settings-result-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className={i === active ? "settings-result active" : "settings-result"}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()} // keep focus in the box
                  onClick={() => go(r)}
                >
                  <span>{r.label}</span>
                  <span className="muted small">{tabLabel(r.tab)}</span>
                </li>
              ))
            )}
          </ul>
        )}
      </div>

      <div className="settings-tabs" role="tablist" aria-label="Settings groups">
        {SETTINGS_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`settings-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`settings-panel-${t.id}`}
            className={tab === t.id ? "settings-tab selected" : "settings-tab"}
            onClick={() => openTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <p className="muted small settings-tab-hint">{SETTINGS_TABS.find((t) => t.id === tab)!.hint}</p>

      <Panel id="customize" tab={tab}>
        <AppearanceSettings />
        <LayoutSettings />
      </Panel>
      <Panel id="preferences" tab={tab}>
        <UnitsSettings />
        <Link id="setting-nutrition" className="card" href="/nutrition?edit=goals">
          <strong>Nutrition goals →</strong>
          <p className="muted small">Edit daily calories, protein, carbs, and fat.</p>
        </Link>
        <TrackingSettings />
        <MotionSettings />
      </Panel>
      <Panel id="notifications" tab={tab}>
        <NotificationSettings active={tab === "notifications"} pushTest={pushTest} />
      </Panel>
      <Panel id="data" tab={tab}>
        <div id="setting-drafts" className="card"><DraftLink /></div>
        <CalendarSyncCard />
        <ImportExportCard />
        <ResetDataCard />
      </Panel>
    </div>
  );
}

function Panel({ id, tab, children }: { id: SettingsTab; tab: SettingsTab; children: React.ReactNode }) {
  return (
    <div
      className="stack settings-panel"
      role="tabpanel"
      id={`settings-panel-${id}`}
      aria-labelledby={`settings-tab-${id}`}
      hidden={tab !== id}
    >
      {children}
    </div>
  );
}
