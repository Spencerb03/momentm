"use client";
// Settings → Data → Calendar sync: a private subscription link for planned
// workouts. The phone calendar checks the link on its own schedule, so plan
// changes show up there without doing anything (one-way: edit plans here).
// Reset gives a new link and stops the old one; Turn off removes it.

import { useEffect, useState } from "react";
import Card from "@/components/Card";
import ConfirmButton from "@/components/ui/ConfirmButton";
import { deleteFeedToken, getFeedToken, newFeedToken } from "@/lib/data/calendar";

export default function CalendarSyncCard() {
  const [token, setToken] = useState<string | null | undefined>(undefined); // undefined = loading
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  // Settings only renders in the browser (after sign-in), so location is safe.
  const [origin] = useState(() => (typeof window === "undefined" ? "" : location.origin));

  useEffect(() => {
    getFeedToken()
      .then(setToken)
      .catch((e: Error) => {
        setError(e.message);
        setToken(null);
      });
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const httpsLink = token ? `${origin}/api/calendar/${token}.ics` : "";
  const webcalLink = httpsLink.replace(/^https?:/, "webcal:");
  const local = /^http:\/\/(localhost|127\.0\.0\.1)/.test(origin);

  async function copy() {
    await navigator.clipboard.writeText(httpsLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Card id="setting-calendar" title="Calendar sync">
      <p className="muted small">
        Show your planned workouts in your phone&apos;s calendar. You add a private link once; your calendar app then
        checks it for changes (Apple Calendar about every hour, Google Calendar can take up to a day). Plans are
        edited here in MOMENTM, not in the calendar. Only workouts with a start time are added; ones planned for
        &quot;any time&quot; stay in MOMENTM.
      </p>

      {token === undefined ? (
        <p className="muted">Loading…</p>
      ) : token === null ? (
        <div className="card-actions">
          <button type="button" className="btn btn-primary" disabled={busy || error !== ""} onClick={() => run(async () => setToken(await newFeedToken()))}>
            Create my calendar link
          </button>
        </div>
      ) : (
        <div className="stack calendar-sync">
          <label className="field">
            <span>Your private calendar link</span>
            <div className="calendar-link">
              <input className="input" readOnly value={httpsLink} onFocus={(e) => e.target.select()} />
              <button type="button" className="btn" onClick={copy}>
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </label>
          {local && (
            <p className="form-message">
              This is a localhost link, which your phone can&apos;t reach. Use the link from the deployed site instead.
            </p>
          )}

          <details>
            <summary>Add it on iPhone</summary>
            <ol className="small calendar-steps">
              <li>
                On your iPhone, open this page and tap{" "}
                <a href={webcalLink}>
                  Subscribe on this device
                </a>
                , then Subscribe.
              </li>
              <li>
                Or: Settings → Apps → Calendar → Calendar Accounts → Add Account → Other → Add Subscribed Calendar, and
                paste the link.
              </li>
            </ol>
          </details>
          <details>
            <summary>Add it to Google Calendar</summary>
            <ol className="small calendar-steps">
              <li>On a computer, open calendar.google.com.</li>
              <li>Next to &quot;Other calendars&quot;, click + → From URL, paste the link, and click Add calendar.</li>
              <li>It then shows on your phone in the Google Calendar app.</li>
            </ol>
          </details>

          <p className="muted small">
            Anyone with this link can see your planned workouts, so keep it private. Reset it to stop an old link working.
          </p>
          <div className="card-actions">
            <ConfirmButton
              label="Reset link"
              question="Make a new link? Calendars using the old one stop updating."
              confirmLabel="Reset"
              disabled={busy}
              onConfirm={() => run(async () => setToken(await newFeedToken()))}
            />
            <ConfirmButton
              label="Turn off"
              danger
              question="Turn off calendar sync? The link stops working."
              confirmLabel="Turn off"
              disabled={busy}
              onConfirm={() =>
                run(async () => {
                  await deleteFeedToken();
                  setToken(null);
                })
              }
            />
          </div>
        </div>
      )}

      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}
    </Card>
  );
}
