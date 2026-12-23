"use client";
import { useEffect, useState, type CSSProperties } from "react";
import { Hourglass, Sparkles } from "lucide-react";
import { Modal, type ToastInput } from "./ui";
import { RollText } from "./Now";
import { usePomodoro } from "./Pomodoro";
import { fmtMinutes } from "../lib/date";
import type { Store } from "../lib/store";

const STOPS = [15, 30, 45, 60];

/** Dialogs and automatic behaviour around Pomodoro sessions. Mounted once inside the app. */
export default function PomodoroFlow({ store, toast, onLogFocus }: {
  store: Store;
  toast: (t: ToastInput) => void;
  onLogFocus: (f: { id: string; minutes: number; at: number }) => void;
}) {
  const p = usePomodoro();
  const [ext, setExt] = useState(15);
  const task = p.taskId ? store.state.tasks.find((t) => t.id === p.taskId) : undefined;
  const taskDone = !!task?.done;
  const taskMissing = !!p.taskId && !task;

  // Completing the linked task (checklist, the Mark complete button, a tick elsewhere) ends the session.
  useEffect(() => {
    if (!p.active || !p.taskId) return;
    if (taskDone) {
      p.finish();
      toast({ title: "Task complete", message: `${task?.title ?? "Task"} · your focus time is saved`, tone: "success" });
    } else if (taskMissing) p.finish(); // the task was deleted: release the timer
  }, [p.active, p.taskId, taskDone, taskMissing]); // eslint-disable-line react-hooks/exhaustive-deps

  const prompt = p.prompt;
  if (!prompt) return null;

  if (prompt.kind === "task-time") {
    const progress = ((ext - STOPS[0]) / (STOPS[STOPS.length - 1] - STOPS[0])) * 100;
    return (
      <Modal title="Time’s up" size="sm" className="top-layer" hideClose onClose={() => {}} footer={<>
        <button className="btn" onClick={() => { p.extend(ext); setExt(15); }}><Hourglass size={15} /> Extend by {fmtMinutes(ext)}</button>
        <button className="btn primary" onClick={() => store.completeTask(prompt.taskId)}>Task completed</button>
      </>}>
        <p className="confirm-text">Your focus time for <b>{prompt.title}</b> has ended. Have you finished it, or do you need a little longer?</p>
        <div className="extend-slider">
          <div className="extend-readout"><output className="study-target-value" htmlFor="extend-range">+<RollText text={String(ext)} label={`${ext} minutes`} /><small>min</small></output></div>
          <input
            id="extend-range" className="preference-range" type="range" min={STOPS[0]} max={STOPS[STOPS.length - 1]} step={15} value={ext}
            aria-label="Extension time" aria-valuetext={`${ext} minutes`} style={{ "--range-progress": `${progress}%` } as CSSProperties}
            onChange={(e) => setExt(Number(e.target.value))}
          />
          <div className="range-ticks" aria-hidden>
            {STOPS.map((m, i) => <span key={m} className={m <= ext ? "on" : ""} style={{ left: `${(i / (STOPS.length - 1)) * 100}%` }}>{m === 60 ? "1 hr" : `${m} m`}</span>)}
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Focus round complete" size="sm" className="top-layer" onClose={p.dismissPrompt} footer={<>
      <button className="btn" onClick={p.dismissPrompt}>Keep as free focus</button>
      <button className="btn primary" onClick={() => { onLogFocus({ id: prompt.entryId, minutes: prompt.minutes, at: prompt.endedAt }); p.dismissPrompt(); }}><Sparkles size={15} /> Log as study task</button>
    </>}>
      <p className="confirm-text">You focused for <b>{fmtMinutes(prompt.minutes)}</b>. It’s already saved to your calendar as a free focus session. Would you like to turn it into a study log with a subject and chapters?</p>
    </Modal>
  );
}
