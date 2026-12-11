"use client";
// Progress chart builder: pick what to show (y) and how to group it (x).
// One series drawn as columns, a line, or an area; follows the Progress
// period, hover for values, and a table view. The numbers come from lib/chartData.ts.

import { useCallback, useMemo, useState } from "react";
import Card from "@/components/Card";
import {
  buildChart,
  groupOptions,
  lineRuns,
  metricOptions,
  niceTicks,
  typeOptions,
  type ChartInput,
  type ChartType,
  type GroupKey,
  type MetricKey,
} from "@/lib/chartData";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { todayKey } from "@/lib/dates";
import type { Period } from "@/lib/stats";

// Last choice, saved on this device per account (so a new account starts on
// daily habit completion, not on whatever another account picked).
const storeKey = (userId: string) => `momentm.chart:${userId}`;
const HEIGHT = 220;
const M = { top: 22, right: 8, bottom: 26, left: 52 };

type Choice = { metric: MetricKey; group: GroupKey; type: ChartType };

function loadChoice(store: string): Choice {
  try {
    const saved = JSON.parse(localStorage.getItem(store) ?? "");
    if (saved?.metric && saved?.group) return { type: "columns", ...saved };
  } catch {
    // nothing saved yet
  }
  return { metric: "completion", group: "day", type: "columns" };
}

export default function ProgressChart({
  input,
  period,
}: {
  input: ChartInput;
  period: Period;
}) {
  const store = storeKey(useAuth().session?.user.id ?? "");
  const [choice, setChoice] = useState(() => loadChoice(store));
  const [showTable, setShowTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(600);

  // Track the chart's width so text stays the right size.
  const wrap = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const ro = new ResizeObserver(([e]) =>
      setWidth(Math.max(240, Math.round(e.contentRect.width))),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const metrics = metricOptions(input.habits);
  // A habit that was archived/deleted falls back to completion.
  const metric = metrics.some((m) => m.value === choice.metric)
    ? choice.metric
    : "completion";
  const groups = groupOptions(metric);
  const group = groups.some((g) => g.value === choice.group)
    ? choice.group
    : "day";
  const types = typeOptions(group);
  // Activities are columns only; the saved type comes back for other groupings.
  const type = types.some((t) => t.value === choice.type)
    ? choice.type
    : "columns";

  function choose(next: Partial<Choice>) {
    const c = { ...choice, metric, group, ...next };
    // Keep the grouping only if the new measure offers it (Activity is workouts only).
    if (!groupOptions(c.metric).some((g) => g.value === c.group))
      c.group = "day";
    setChoice(c);
    setHover(null);
    localStorage.setItem(store, JSON.stringify(c));
  }

  const chart = useMemo(
    () => buildChart(metric, group, period, todayKey(), input),
    [metric, group, period, input],
  );

  const values = chart.points
    .map((p) => p.value)
    .filter((v): v is number => v !== null);
  const hasData = values.some((v) => v > 0);
  const top = chart.max ?? Math.max(...values, 0);
  // Weight on a line/area uses a tight axis around the data, not 0.
  const tight = !chart.zeroBased && type !== "columns" && values.length > 0;
  const ticks = tight
    ? niceTicks(Math.max(...values), Math.min(...values))
    : niceTicks(top);
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];

  const plotW = width - M.left - M.right;
  const plotH = HEIGHT - M.top - M.bottom;
  const n = chart.points.length;
  const slot = n ? plotW / n : plotW;
  const barW = Math.max(1, Math.min(24, slot * 0.7, slot - 2));
  const y = (v: number) => M.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH;
  const labelEvery = Math.max(
    1,
    Math.ceil(n / Math.max(1, Math.floor(plotW / 56))),
  );
  const peak = values.length
    ? chart.points.findIndex((p) => p.value === Math.max(...values))
    : -1;

  const groupedMetrics = metrics.reduce<Record<string, typeof metrics>>(
    (acc, m) => {
      (acc[m.group] ??= []).push(m);
      return acc;
    },
    {},
  );

  const hovered = hover !== null ? chart.points[hover] : null;
  const hoverX = hover !== null ? M.left + slot * hover + slot / 2 : 0;

  return (
    <Card title="Chart">
      <div className="chart-controls">
        <label className="field">
          Show
          <select
            className="input"
            value={metric}
            onChange={(e) => choose({ metric: e.target.value as MetricKey })}
          >
            {Object.entries(groupedMetrics).map(([g, list]) => (
              <optgroup key={g} label={g}>
                {list.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="field">
          By
          <select
            className="input"
            value={group}
            onChange={(e) => choose({ group: e.target.value as GroupKey })}
          >
            {groups.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Chart type
          <select
            className="input"
            value={type}
            disabled={types.length === 1}
            onChange={(e) => choose({ type: e.target.value as ChartType })}
          >
            {types.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn btn-small chart-toggle"
          onClick={() => setShowTable((t) => !t)}
        >
          {showTable ? "Show chart" : "Show table"}
        </button>
      </div>

      <h3 className="chart-title">{chart.title}</h3>

      {!hasData ? (
        <p className="muted small chart-empty">{emptyMessage(metric, input.habits.length > 0)}</p>
      ) : showTable ? (
        <div className="chart-table-wrap">
          <table className="chart-table">
            <thead>
              <tr>
                <th scope="col">
                  {groups.find((g) => g.value === group)?.label}
                </th>
                <th scope="col">Value</th>
              </tr>
            </thead>
            <tbody>
              {chart.points.map((p) => (
                <tr key={p.key}>
                  <td>{p.label}</td>
                  <td>{p.value === null ? "–" : chart.format(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className="chart-wrap"
          ref={wrap}
          onMouseLeave={() => setHover(null)}
        >
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`${chart.title}. Use "Show table" for the values.`}
          >
            {/* gridlines + y labels */}
            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={M.left}
                  x2={width - M.right}
                  y1={y(t)}
                  y2={y(t)}
                  className="chart-grid"
                />
                <text
                  x={M.left - 6}
                  y={y(t)}
                  dy="0.32em"
                  textAnchor="end"
                  className="chart-axis"
                >
                  {chart.format(t)}
                </text>
              </g>
            ))}

            {type !== "columns" && (
              <g>
                {(chart.connectGaps
                  ? [
                      chart.points.flatMap((p, i) =>
                        p.value === null ? [] : [i],
                      ),
                    ].filter((r) => r.length)
                  : lineRuns(chart.points.map((p) => p.value))
                ).map((run) => {
                  const xy = run.map((i) => [
                    M.left + slot * i + slot / 2,
                    y(chart.points[i].value!),
                  ]);
                  const line = xy
                    .map(([px, py], k) => `${k ? "L" : "M"}${px},${py}`)
                    .join(" ");
                  const base = M.top + plotH;
                  return (
                    <g key={run[0]}>
                      {type === "area" && run.length > 1 && (
                        <path
                          className="chart-area"
                          d={`${line} L${xy[xy.length - 1][0]},${base} L${xy[0][0]},${base} Z`}
                        />
                      )}
                      {run.length > 1 && (
                        <path className="chart-line" d={line} />
                      )}
                    </g>
                  );
                })}
                {hover !== null && (
                  <line
                    x1={hoverX}
                    x2={hoverX}
                    y1={M.top}
                    y2={M.top + plotH}
                    className="chart-crosshair"
                  />
                )}
                {chart.points.map((p, i) => {
                  // Dots on every point when there's room; otherwise the last,
                  // the peak, the hovered one, and lone points between gaps.
                  if (p.value === null) return null;
                  const lone =
                    chart.points[i - 1]?.value == null &&
                    chart.points[i + 1]?.value == null;
                  if (!(
                    n <= 31 ||
                    i === hover ||
                    i === peak ||
                    i === n - 1 ||
                    lone
                  ))
                    return null;
                  return (
                    <circle
                      key={p.key}
                      cx={M.left + slot * i + slot / 2}
                      cy={y(p.value)}
                      r={i === hover ? 5 : 4}
                      className="chart-dot"
                    />
                  );
                })}
              </g>
            )}

            {chart.points.map((p, i) => {
              const cx = M.left + slot * i + slot / 2;
              const h = p.value
                ? ((p.value - yMin) / (yMax - yMin)) * plotH
                : 0;
              const r = Math.min(4, barW / 2, h);
              const x0 = cx - barW / 2;
              const yb = M.top + plotH;
              return (
                <g key={p.key}>
                  {type === "columns" && h > 0 && (
                    <path
                      className={
                        hover === i ? "chart-bar hovered" : "chart-bar"
                      }
                      d={`M${x0},${yb} V${yb - h + r} Q${x0},${yb - h} ${x0 + r},${yb - h} H${x0 + barW - r} Q${x0 + barW},${yb - h} ${x0 + barW},${yb - h + r} V${yb} Z`}
                    />
                  )}
                  {i === peak && h > 0 && hover !== i && (
                    <text
                      x={cx}
                      y={yb - h - (type === "columns" ? 6 : 10)}
                      textAnchor="middle"
                      className="chart-value"
                    >
                      {chart.format(p.value!)}
                    </text>
                  )}
                  {i % labelEvery === 0 && (
                    <text
                      x={cx}
                      y={HEIGHT - 8}
                      textAnchor="middle"
                      className="chart-axis"
                    >
                      {p.label}
                    </text>
                  )}
                  {/* hover target: the whole column */}
                  <rect
                    x={M.left + slot * i}
                    y={M.top}
                    width={slot}
                    height={plotH}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                    onClick={() => setHover(i)}
                  />
                </g>
              );
            })}
          </svg>

          {hovered && (
            <div
              className="chart-tooltip"
              style={{
                left: Math.min(Math.max(hoverX, 70), width - 70),
                top: M.top - 4,
              }}
              role="status"
            >
              <span className="muted small">{hovered.label}</span>
              <strong>
                {hovered.value === null
                  ? "No entry"
                  : chart.format(hovered.value)}
              </strong>
            </div>
          )}
        </div>
      )}

      {chart.note && <p className="muted small chart-note">{chart.note}</p>}
    </Card>
  );
}

/** What to do so this chart has something to show. */
function emptyMessage(metric: MetricKey, hasHabits: boolean) {
  switch (metric) {
    case "completion":
      return hasHabits ? (
        "Check off habits on Today and your completion shows up here."
      ) : (
        <>
          No habits yet.{" "}
          <Link href="/habits" className="link-button">
            Create a habit
          </Link>{" "}
          to start charting.
        </>
      );
    case "workout_minutes":
    case "workout_count":
      return (
        <>
          No workouts in this period.{" "}
          <Link href="/workouts" className="link-button">
            Log a workout
          </Link>{" "}
          to see it here.
        </>
      );
    case "mood":
      return "Pick a mood in Today's journal to chart how you're feeling.";
    case "weight":
      return "Log a weigh-in in the Weight card below to start the line.";
    default:
      return "Log this habit on Today to see it here.";
  }
}
