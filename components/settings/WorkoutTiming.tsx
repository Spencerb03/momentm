import { leads, type Timing } from "@/lib/notifications";
import css from "./notifications.module.css";

export function WorkoutTiming({
  value,
  change,
  inherit = "Use defaults",
  required = false,
  event = false,
}: {
  value?: Timing | null;
  change: (v: Timing | null) => void;
  inherit?: string;
  required?: boolean;
  event?: boolean;
}) {
  const times = value?.leads ?? [];
  return (
    <div className="stack-tight">
      {!required && (
        <label className="field">
          Reminders
          <select
            className="input"
            value={!value ? "inherit" : times.length ? "custom" : "off"}
            onChange={(e) =>
              change(
                e.target.value === "inherit" ? null : { leads: e.target.value === "off" ? [] : [60, 15], late: 0 },
              )
            }
          >
            <option value="inherit">{inherit}</option>
            <option value="custom">Custom</option>
            <option value="off">Off</option>
          </select>
        </label>
      )}
      {value && times.length > 0 && (
        <>
          <strong>Before {event ? "the event" : "the workout"}</strong>
          <div className={css.chips}>
            {leads
              .filter((n) => n > 0)
              .map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={times.includes(n)}
                  disabled={times.length === 1 && times.includes(n)}
                  onClick={() =>
                    change({
                      ...value,
                      leads: leads.filter((l) => (l === n ? !times.includes(l) : times.includes(l))),
                    })
                  }
                >
                  {n} min
                </button>
              ))}
          </div>
          <label>
            <input
              type="checkbox"
              checked={times.includes(0)}
              disabled={times.length === 1 && times.includes(0)}
              onChange={(e) =>
                change({ ...value, leads: e.target.checked ? [...times, 0] : times.filter((n) => n !== 0) })
              }
            />{" "}
            Also remind me at the start
          </label>
          {!event && (
            <label className="field">
              If I haven’t started by the planned end
              <select
                className="input"
                value={value.late}
                onChange={(e) => change({ ...value, late: Number(e.target.value) })}
              >
                {[0, 15, 30, 60, 90, 120].map((n) => (
                  <option key={n} value={n}>
                    {n ? n + " min after the end" : "Off"}
                  </option>
                ))}
              </select>
              <small>Uses a 60-minute workout if duration is blank.</small>
            </label>
          )}
        </>
      )}
    </div>
  );
}
