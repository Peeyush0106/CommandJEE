"use client";
import { Gauge } from "lucide-react";
import { Progress } from "./ui";
import { fmtLong } from "../lib/date";
import { pace } from "../lib/stats";
import type { State } from "../lib/store";

/** "You completed tasks worth 2 hr in 1 hr 34 mins!": planned (worth) vs actual Pomodoro time. */
export default function PaceCard({ state, from, to, title = "Planned vs actual", showEmpty = false }: { state: State; from?: string; to?: string; title?: string; showEmpty?: boolean }) {
  const p = pace(state, from, to);
  if (!p.tasks && !showEmpty) return null;
  const plural = p.tasks === 1 ? "task" : "tasks";
  let headline: string;
  let sub: string;
  let tone: "good" | "over" | "idle" = "good";
  if (!p.tasks) {
    headline = "No timed tasks yet";
    sub = "Run a task-linked Pomodoro and finish the task to see how your actual study time compares with your plan.";
    tone = "idle";
  } else if (p.saved > 0) {
    headline = `You completed tasks worth ${fmtLong(p.worth)} in ${fmtLong(p.actual)}!`;
    sub = `${fmtLong(p.saved)} faster than planned across ${p.tasks} ${plural}.`;
  } else if (p.saved === 0) {
    headline = `You completed tasks worth ${fmtLong(p.worth)} in exactly that time.`;
    sub = `Right on plan across ${p.tasks} ${plural}.`;
  } else {
    headline = `Tasks worth ${fmtLong(p.worth)} took you ${fmtLong(p.actual)}.`;
    sub = `${fmtLong(-p.saved)} over plan across ${p.tasks} ${plural}. Consider giving similar blocks more room.`;
    tone = "over";
  }
  return (
    <div className={`pace-card ${tone}`}>
      <div className="pace-head"><Gauge size={15} /><span>{title}</span></div>
      <b className="pace-line">{headline}</b>
      <p className="muted small">{sub}</p>
      {p.tasks > 0 && (
        <div className="pace-bars">
          <div className="time-row"><span>Planned</span><Progress value={100} color="var(--panel-3)" /><b>{fmtLong(p.worth)}</b></div>
          <div className="time-row"><span>Actual</span><Progress value={Math.min(100, (p.actual / Math.max(p.worth, 1)) * 100)} color={tone === "over" ? "var(--amber)" : "var(--green)"} /><b>{fmtLong(p.actual)}</b></div>
        </div>
      )}
      {p.untimed > 0 && <p className="muted tiny">{p.untimed} completed block{p.untimed === 1 ? "" : "s"} weren’t timed with a Pomodoro and count at their planned length.</p>}
    </div>
  );
}
