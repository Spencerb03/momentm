import { useState } from "react";
import { WorkoutTiming } from "../settings/WorkoutTiming";
import { type DayEvent, removeEvent, saveEvent, setOccurrence } from "@/lib/data/schedule";
import type { PlannedWorkout } from "@/lib/types";
import { formatDayLabel } from "@/lib/dates";
import ConfirmButton from "../ui/ConfirmButton";

export function EventEditor({
  initial,
  finish,
}: {
  initial: DayEvent;
  finish: (saved?: DayEvent | null) => void;
}) {
  const [v, set] = useState(initial);
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  async function submit(remove = false) {
    wait(true);
    try {
      if (remove) {
        await removeEvent(v.id);
        finish(null);
      } else finish(await saveEvent({ ...v, title: v.title.trim() }));
    } catch {
      report("Couldn’t update the event. Try again.");
      wait(false);
    }
  }
  return (
    <form
      className="form card-body"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <strong>{formatDayLabel(v.event_date)}</strong>
      <label className="field">
        Event name
        <input
          className="input"
          required
          maxLength={64}
          value={v.title}
          onChange={(e) => set({ ...v, title: e.target.value })}
        />
      </label>
      <label className="field">
        Start time
        <input
          className="input"
          type="time"
          required
          value={v.start_time.slice(0, 5)}
          onChange={(e) => set({ ...v, start_time: e.target.value })}
        />
      </label>
      <WorkoutTiming
        event
        inherit="Use event defaults"
        value={v.reminder}
        change={(reminder) => set({ ...v, reminder })}
      />
      <small>Save notification settings once to set your time zone. Alerts show the event name.</small>
      <label>
        <input type="checkbox" checked={v.publish} onChange={(e) => set({ ...v, publish: e.target.checked })} />{" "}
        Include in my shared calendar feed (1 hour)
      </label>
      {error && <small role="alert">{error}</small>}
      <div className="row-actions">
        <button className="btn btn-primary" disabled={busy || !v.title.trim()}>
          Save event
        </button>
        <button className="btn" type="button" onClick={() => finish()} disabled={busy}>
          Cancel
        </button>
        {v.id && (
          <ConfirmButton label="Delete event" question="Delete this event?" onConfirm={() => submit(true)} />
        )}
      </div>
    </form>
  );
}
export function DateReminder({
  plan,
  date,
  finish,
}: {
  plan: PlannedWorkout;
  date: string;
  finish: (saved?: PlannedWorkout) => void;
}) {
  const [value, set] = useState(plan.reminder_dates?.[date] ?? null);
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  return (
    <div className="card-body stack-tight">
      <strong>{formatDayLabel(date)} only</strong>
      <WorkoutTiming value={value} change={set} inherit="Follow series" />
      {error && <small role="alert">{error}</small>}
      <div className="row-actions">
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={async () => {
            wait(true);
            try {
              finish(await setOccurrence(plan.id, date, "reminder", value));
            } catch {
              report("Couldn’t update reminders.");
              wait(false);
            }
          }}
        >
          Save for this date
        </button>
        <button className="btn" disabled={busy} onClick={() => finish()}>
          Cancel
        </button>
      </div>
    </div>
  );
}
