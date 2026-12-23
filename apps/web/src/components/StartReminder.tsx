"use client";
import { useEffect, useRef, useState } from "react";
import { BellRing } from "lucide-react";
import { Modal } from "./ui";
import { useNow } from "./Now";
import { usePomodoro } from "./Pomodoro";
import { endTime, fmtMinutes, localStart } from "../lib/date";
import type { Task } from "../lib/store";

const WINDOW_MS = 120_000; // only blocks that start while the app is open (tolerates throttled tabs)

/** Central dialog shown when a scheduled block's start time arrives. "Ok, proceed" opens the Pomodoro for that block. */
export default function StartReminder({ tasks, uid }: { tasks: Task[]; uid: string }) {
  const now = useNow();
  const pomo = usePomodoro();
  const [due, setDue] = useState<Task | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const storeKey = `commandjee.reminded.${uid}`;

  useEffect(() => {
    if (due) return;
    if (!seen.current) {
      try { seen.current = new Set(JSON.parse(sessionStorage.getItem(storeKey) ?? "[]")); }
      catch { seen.current = new Set(); }
    }
    const t = now.getTime();
    const hit = tasks.find((task) => {
      if (task.done || task.logged || task.kind === "coaching") return false;
      if (seen.current!.has(`${task.id}@${task.date}T${task.time}`)) return false;
      const start = localStart(task.date, task.time).getTime();
      return t >= start && t - start < WINDOW_MS && t < start + task.minutes * 60_000;
    });
    if (!hit) return;
    seen.current.add(`${hit.id}@${hit.date}T${hit.time}`);
    try { sessionStorage.setItem(storeKey, JSON.stringify([...seen.current])); } catch { /* ignore */ }
    setDue(hit);
  }, [now, due, tasks, storeKey]);

  if (!due) return null;
  const locked = pomo.active && !!pomo.taskId; // a task-linked timer cannot be replaced
  const end = localStart(due.date, due.time).getTime() + due.minutes * 60_000;
  const minutesLeft = (at: number) => Math.max(1, Math.ceil((end - at) / 60_000));
  const proceed = () => {
    if (locked) return;
    pomo.start({ id: due.id, title: due.title }, minutesLeft(Date.now()));
    setDue(null);
  };

  return (
    <Modal title="Time to start" size="sm" className="top-layer" onClose={() => setDue(null)} footer={<>
      <button className="btn" onClick={() => setDue(null)}>Not now</button>
      <button className="btn primary" disabled={locked} onClick={proceed}>Ok, proceed</button>
    </>}>
      <div className="reminder">
        <span className="reminder-icon"><BellRing size={22} /></span>
        <p className="confirm-text">
          <b>{due.title}</b> is scheduled to start now ({due.time}–{endTime(due.time, due.minutes)}).
          Pressing <b>Ok, proceed</b> opens the Pomodoro timer set to {fmtMinutes(minutesLeft(now.getTime()))} of focus.
          {locked ? " A task-linked timer is still running, so finish that task first." : pomo.active ? " This will replace the timer that's currently running." : ""}
        </p>
      </div>
    </Modal>
  );
}
