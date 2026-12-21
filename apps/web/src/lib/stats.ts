import { COUNTED_KINDS } from "./constants";
import { addDays, tasksForLogicalDay } from "./date";
import type { State } from "./store";

/**
 * Minutes studied on a logical day: completed study/revision/mock blocks (including
 * logged sessions) plus Pomodoro focus time.
 * A Pomodoro linked to a block that is already done is skipped, because that block's
 * own minutes are already counted.
 */
export const studiedOn = (s: State, date: string) => {
  const fromBlocks = tasksForLogicalDay(s.tasks, date, s.dayStartMinutes)
    .filter((t) => t.done && COUNTED_KINDS.includes(t.kind))
    .reduce((a, t) => a + t.minutes, 0);
  const doneIds = new Set(s.tasks.filter((t) => t.done).map((t) => t.id));
  const fromFocus = s.focusLog
    .filter((f) => f.date === date && !(f.taskId && doneIds.has(f.taskId)))
    .reduce((a, f) => a + f.minutes, 0);
  return fromBlocks + fromFocus;
};

/** Consecutive days (ending today, or yesterday if nothing is done yet today) with any completed study block. */
export function streak(s: State, today: string) {
  const has = (d: string) => studiedOn(s, d) > 0;
  let d = has(today) ? today : addDays(today, -1);
  let n = 0;
  while (has(d) && n < 3650) { n++; d = addDays(d, -1); }
  return n;
}
