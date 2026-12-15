"use client";
// Shared logic for the Preferences cards (Units, Tracking & workouts,
// Motivation & motion). Each card edits a few fields and saves on its own:
// saving merges its fields into the latest saved preferences, so one card
// never undoes another's changes.
// Preferences are saved in profiles.preferences; distance and pool units are
// saved on the profile. Both apply on this device right away.

import { useEffect, useState } from "react";
import ConfirmButton from "@/components/ui/ConfirmButton";
import { useProfile } from "@/components/ProfileProvider";
import { getPreferences, prefsError, savePreferences } from "@/lib/data/preferences";
import type { Preferences } from "@/lib/preferences";
import { applyPrefs, cachedPrefs, usePrefs } from "@/lib/prefsStore";
import type { Profile } from "@/lib/types";

export type Units = Pick<Profile, "distance_unit" | "pool_unit">;

// The account's copy wins over this device's cache: fetch it once per visit.
let accountLoaded = false;

export function usePrefsSection<D>(opts: {
  /** Saved values → this card's fields. */
  read: (prefs: Preferences, units: Units) => D;
  /** This card's fields → what to save. */
  write: (d: D) => { prefs: Partial<Preferences>; units?: Partial<Units> };
  validate?: (d: D) => string | null;
}) {
  const { profile, save: saveProfile } = useProfile();
  const prefs = usePrefs();
  const units: Units = { distance_unit: profile.distance_unit, pool_unit: profile.pool_unit };
  const saved = opts.read(prefs, units);

  // null = not editing, so the card shows the saved values (and follows them).
  const [draft, setDraft] = useState<D | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (accountLoaded) return;
    accountLoaded = true;
    getPreferences()
      .then((p) => p && applyPrefs(p))
      .catch((err: Error) => setNotice(err.message));
  }, []);

  const value = draft ?? saved;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(saved);

  function set(next: Partial<D>) {
    setDraft({ ...value, ...next });
    setError("");
    setNotice("");
  }

  async function save(d: D = value, done = "Saved ✓") {
    const problem = opts.validate?.(d);
    if (problem) return setError(problem);
    const out = opts.write(d);
    const next = { ...cachedPrefs(), ...out.prefs };
    setBusy(true);
    setError("");
    applyPrefs(next); // this device, right away
    const problems: string[] = [];
    try {
      await savePreferences(next);
    } catch (err) {
      problems.push(prefsError((err as Error).message));
    }
    const u = out.units;
    if (u && Object.entries(u).some(([k, v]) => profile[k as keyof Units] !== v)) {
      try {
        await saveProfile({ ...profile, ...u });
      } catch (err) {
        problems.push((err as Error).message);
      }
    }
    setDraft(null);
    setNotice(problems.length ? `Applied on this device. ${problems.join(" ")}` : done);
    setBusy(false);
  }

  return { value, set, dirty, busy, error, notice, save, discard: () => setDraft(null) };
}

/** Error, then Save/Discard while editing, else Reset (+ last notice). */
export function SectionFooter({
  section,
  resetQuestion,
  onReset,
}: {
  section: { dirty: boolean; busy: boolean; error: string; notice: string; save: () => void; discard: () => void };
  resetQuestion: string;
  onReset: () => void;
}) {
  const { dirty, busy, error, notice } = section;
  return (
    <>
      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}
      {dirty ? (
        <div className="card-actions save-bar">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => section.save()}>
            {busy ? "Saving…" : "Save & apply"}
          </button>
          <button type="button" className="btn" disabled={busy} onClick={section.discard}>
            Discard
          </button>
          <span className="muted small">You have unsaved changes.</span>
        </div>
      ) : (
        <div className="card-actions">
          <ConfirmButton
            label="Reset to defaults"
            question={resetQuestion}
            confirmLabel="Reset"
            disabled={busy}
            onConfirm={onReset}
          />
          {notice && <span className="muted small">{notice}</span>}
        </div>
      )}
    </>
  );
}
