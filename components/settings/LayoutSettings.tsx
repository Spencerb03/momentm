"use client";
// Settings → Dashboard & layout: Today sections (show/hide, order), habit
// order, density, where completed habits go, the landing page, and where the
// main navigation sits. Changes
// are a draft until "Save & apply"; then they apply on this device and save
// to the account.

import { useEffect, useState } from "react";
import Card from "@/components/Card";
import ConfirmButton from "@/components/ui/ConfirmButton";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { listHabits } from "@/lib/data/habits";
import {
  getLayoutSettings,
  layoutError,
  saveLayoutSettings,
} from "@/lib/data/layout";
import {
  DEFAULT_LAYOUT,
  LANDING_PAGES,
  move,
  orderHabits,
  saveOrder,
  SECTIONS,
  type CompletedPlacement,
  type Density,
  type LandingPage,
  type LayoutSettings as Layout,
  type NavSide,
  type PhoneBar,
} from "@/lib/layout";
import { applyLayout, cachedLayout } from "@/lib/layoutStore";
import type { Habit } from "@/lib/types";

export default function LayoutSettings() {
  const [saved, setSaved] = useState<Layout>(cachedLayout);
  const [draft, setDraft] = useState<Layout>(saved);
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getLayoutSettings()
      .then((l) => {
        if (!l) return;
        setSaved(l);
        setDraft(l);
      })
      .catch((err: Error) => setNotice(err.message));
    listHabits()
      .then((all) => setHabits(all.filter((h) => !h.archived_at)))
      .catch(() => setHabits([]));
  }, []);

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const update = (next: Partial<Layout>) =>
    setDraft((d) => ({ ...d, ...next }));

  async function save(next: Layout, done = "Saved ✓") {
    setBusy(true);
    applyLayout(next); // this device, right away
    try {
      await saveLayoutSettings(next);
      setNotice(done);
    } catch (err) {
      setNotice(
        `Applied on this device. ${layoutError((err as Error).message)}`,
      );
    } finally {
      setSaved(next);
      setDraft(next);
      setBusy(false);
    }
  }

  // Habits in the draft order, split like Today (daily, then weekly).
  const ordered = orderHabits(habits ?? [], draft.habitOrder);
  const groups = [
    { label: "Daily", list: ordered.filter((h) => h.frequency === "daily") },
    { label: "Weekly", list: ordered.filter((h) => h.frequency === "weekly") },
  ];
  function moveHabit(group: Habit[], index: number, dir: -1 | 1) {
    const moved = move(group, index, dir);
    const shown = groups
      .flatMap((g) => (g.list === group ? moved : g.list))
      .map((h) => h.id);
    update({ habitOrder: saveOrder(shown, draft.habitOrder) });
  }

  const label = (id: string) => SECTIONS.find((s) => s.id === id)!;

  return (
    <Card id="setting-layout" title="Dashboard & layout">
      <div className="layout-grid">
        <fieldset className="field">
          <legend>Today page sections</legend>
          <ul className="order-list">
            {draft.sections.map((s, i) => {
              const info = label(s.id);
              return (
                <li key={s.id}>
                  <label
                    className={
                      info.optional ? "order-check" : "order-check muted"
                    }
                  >
                    <input
                      type="checkbox"
                      checked={s.visible}
                      disabled={!info.optional}
                      onChange={(e) =>
                        update({
                          sections: draft.sections.map((x) =>
                            x.id === s.id
                              ? { ...x, visible: e.target.checked }
                              : x,
                          ),
                        })
                      }
                    />
                    {info.label}
                    {!info.optional && (
                      <span className="small"> (always shown)</span>
                    )}
                  </label>
                  <OrderButtons
                    name={info.label}
                    first={i === 0}
                    last={i === draft.sections.length - 1}
                    onMove={(dir) =>
                      update({ sections: move(draft.sections, i, dir) })
                    }
                  />
                </li>
              );
            })}
            <li>
              <label className="order-check">
                <input
                  type="checkbox"
                  checked={draft.showReview}
                  onChange={(e) => update({ showReview: e.target.checked })}
                />
                End-of-day review button
                <span className="muted small"> (top of Today)</span>
              </label>
            </li>
          </ul>
        </fieldset>

        {draft.showReview && <div className="form"><label className="field">
          Highlight unfinished review after
          <input type="time" className="input" value={draft.reviewTime}
            onChange={e=>update({reviewTime:e.target.value||"21:00"})}/>
          <small className="muted">Available all day. Notification times are set separately.</small>
        </label></div>}
        <fieldset className="field">
          <legend>Habit order</legend>
          {habits === null ? (
            <p className="muted small">Loading habits…</p>
          ) : habits.length === 0 ? (
            <p className="muted small">No active habits yet.</p>
          ) : (
            groups
              .filter((g) => g.list.length > 0)
              .map((g) => (
                <div key={g.label}>
                  <span className="muted small order-group">{g.label}</span>
                  <ul className="order-list">
                    {g.list.map((h, i) => (
                      <li key={h.id}>
                        <span>{h.name}</span>
                        <OrderButtons
                          name={h.name}
                          first={i === 0}
                          last={i === g.list.length - 1}
                          onMove={(dir) => moveHabit(g.list, i, dir)}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              ))
          )}
        </fieldset>
      </div>

      <div className="field-row">
        <SegmentedControl<Density>
          name="density"
          label="Layout"
          value={draft.density}
          onChange={(density) => update({ density })}
          options={[
            { value: "comfortable", label: "Comfortable" },
            { value: "compact", label: "Compact" },
          ]}
        />
        <SegmentedControl<CompletedPlacement>
          name="completed"
          label="Completed habits"
          value={draft.completed}
          onChange={(completed) => update({ completed })}
          options={[
            { value: "stay", label: "Stay in place" },
            { value: "bottom", label: "Move to bottom" },
          ]}
        />
        <label className="field">
          Default landing page
          <select
            className="input"
            value={draft.landing}
            onChange={(e) => update({ landing: e.target.value as LandingPage })}
          >
            {LANDING_PAGES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted small">
        The landing page opens when you go to the app&apos;s main address (or
        tap the MOMENTM logo).
      </p>

      <div className="field-row" id="setting-nav-position">
        <SegmentedControl<NavSide>
          name="nav-side"
          label="Sidebar (computer & tablet)"
          value={draft.navSide}
          onChange={(navSide) => update({ navSide })}
          options={[
            { value: "left", label: "Left" },
            { value: "right", label: "Right" },
          ]}
        />
        <SegmentedControl<PhoneBar>
          name="phone-bar"
          label="Tab bar (phone)"
          value={draft.phoneBar}
          onChange={(phoneBar) => update({ phoneBar })}
          options={[
            { value: "bottom", label: "Bottom" },
            { value: "top", label: "Top" },
          ]}
        />
      </div>

      {dirty ? (
        <div className="card-actions save-bar">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => save(draft)}
          >
            {busy ? "Saving…" : "Save & apply"}
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => setDraft(saved)}
          >
            Discard
          </button>
          <span className="muted small">You have unsaved changes.</span>
        </div>
      ) : (
        <div className="card-actions">
          <ConfirmButton
            label="Reset layout"
            question="Reset the dashboard layout, habit order, and these options to the original?"
            confirmLabel="Reset"
            disabled={busy}
            onConfirm={() => save(DEFAULT_LAYOUT, "Layout reset ✓")}
          />
          {notice && <span className="muted small">{notice}</span>}
        </div>
      )}
    </Card>
  );
}

function OrderButtons({
  name,
  first,
  last,
  onMove,
}: {
  name: string;
  first: boolean;
  last: boolean;
  onMove: (dir: -1 | 1) => void;
}) {
  return (
    <span className="order-buttons">
      <button
        type="button"
        className="btn btn-icon btn-small"
        disabled={first}
        aria-label={`Move ${name} up`}
        onClick={() => onMove(-1)}
      >
        ▲
      </button>
      <button
        type="button"
        className="btn btn-icon btn-small"
        disabled={last}
        aria-label={`Move ${name} down`}
        onClick={() => onMove(1)}
      >
        ▼
      </button>
    </span>
  );
}
