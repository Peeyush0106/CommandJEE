import { COUNTED_KINDS } from "./constants";
import { addDays, tasksForLogicalDay } from "./date";
import type { State, Task } from "./store";

/**
 * Planned vs actual time.
 * - A block's *planned* time is its scheduled length (task.minutes).
 * - Its *actual* time is the Pomodoro focus recorded against it (focusLog entries with its taskId).
 * - Blocks with no Pomodoro (ticked off, or logged by hand) have no actual measurement, so they
 *   count at their planned length once done and are reported as "untimed".
 */

/** Minutes of Pomodoro focus linked to each task. */
export function focusByTask(s: State) {
  const m = new Map<string, number>();
  for (const f of s.focusLog) if (f.taskId) m.set(f.taskId, (m.get(f.taskId) ?? 0) + f.minutes);
  return m;
}

/** Actual time spent on a task: its Pomodoro time if it has any, otherwise its planned length once done. */
export function actualMinutes(s: State, t: Task, byTask: Map<string, number> = focusByTask(s)) {
  const f = byTask.get(t.id);
  if (f !== undefined) return f;
  return t.done && COUNTED_KINDS.includes(t.kind) ? t.minutes : 0;
}

/** Minutes studied on a logical day: all Pomodoro focus that day, plus done blocks that were never timed. */
export const studiedOn = (s: State, date: string) => {
  const byTask = focusByTask(s);
  const fromFocus = s.focusLog.filter((f) => f.date === date).reduce((a, f) => a + f.minutes, 0);
  const fromBlocks = tasksForLogicalDay(s.tasks, date, s.dayStartMinutes)
    .filter((t) => t.done && COUNTED_KINDS.includes(t.kind) && !byTask.has(t.id))
    .reduce((a, t) => a + t.minutes, 0);
  return fromFocus + fromBlocks;
};

/** All-time studied minutes (same rules as studiedOn). */
export function totalStudied(s: State) {
  const byTask = focusByTask(s);
  const fromFocus = s.focusLog.reduce((a, f) => a + f.minutes, 0);
  const fromBlocks = s.tasks.filter((t) => t.done && COUNTED_KINDS.includes(t.kind) && !byTask.has(t.id)).reduce((a, t) => a + t.minutes, 0);
  return fromFocus + fromBlocks;
}

export type Pace = { tasks: number; worth: number; actual: number; saved: number; untimed: number };

/** Completed, Pomodoro-timed tasks (optionally limited to a start-date range): what they were worth vs what they took. */
export function pace(s: State, from?: string, to?: string): Pace {
  const byTask = focusByTask(s);
  let tasks = 0, worth = 0, actual = 0, untimed = 0;
  for (const t of s.tasks) {
    if (!t.done || !COUNTED_KINDS.includes(t.kind)) continue;
    if ((from && t.date < from) || (to && t.date > to)) continue;
    const f = byTask.get(t.id);
    if (f === undefined) { untimed++; continue; }
    tasks++; worth += t.minutes; actual += f;
  }
  return { tasks, worth, actual, saved: worth - actual, untimed };
}

/** Consecutive days (ending today, or yesterday if nothing is done yet today) with any study time. */
export function streak(s: State, today: string) {
  const has = (d: string) => studiedOn(s, d) > 0;
  let d = has(today) ? today : addDays(today, -1);
  let n = 0;
  while (has(d) && n < 3650) { n++; d = addDays(d, -1); }
  return n;
}
