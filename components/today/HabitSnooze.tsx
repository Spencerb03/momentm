import { useState } from "react";
import { snoozes } from "@/lib/notifications";
import { snoozeHabit } from "@/lib/data/habits";
import { usePrefs } from "@/lib/prefsStore";
export default function HabitSnooze({ id }: { id: string }) {
  const [delay, setDelay] = useState(usePrefs().notifications?.snooze ?? 15);
  const [status, setStatus] = useState("");
  return (
    <div className="row-actions">
      <select
        className="input"
        style={{ maxWidth: "8rem" }}
        aria-label="Snooze duration"
        value={delay}
        onChange={(e) => {
          setStatus("");
          setDelay(Number(e.target.value));
        }}
      >
        {snoozes.map((n) => (
          <option key={n} value={n}>
            {n} min
          </option>
        ))}
      </select>
      <button
        type="button"
        className="btn btn-small"
        disabled={status === "Saving…"}
        onClick={async () => {
          setStatus("Saving…");
          try {
            await snoozeHabit(id, delay);
            setStatus("Snoozed for " + delay + " min");
          } catch {
            setStatus("Couldn’t snooze. Try again before midnight.");
          }
        }}
      >
        Snooze
      </button>
      <small role="status">{status}</small>
    </div>
  );
}
