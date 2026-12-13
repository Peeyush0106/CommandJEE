"use client";
import { Moon, Sun } from "lucide-react";
import type { User } from "firebase/auth";
import { CardHead, Segmented } from "../ui";
import { fmtDate } from "../../lib/date";
import type { Store } from "../../lib/store";
import AccountSecurity from "../AccountSecurity";
import ClassManager from "../ClassManager";
import { DayStartSlider, StudyTargetSlider } from "../StudyPreferenceSliders";

type AccountMeta = { deletionRequestedAt?: number; exportRequestedAt?: number; exportAvailableAt?: number; exportLastAt?: number; exportDownloadedAt?: number };

export default function Settings({ store, user, accountMeta, signOut }: { store: Store; user: User; accountMeta: AccountMeta; signOut: () => Promise<void> }) {
  const { state } = store;
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Device local time";
  return (
    <div className="settings-stack">
      <div className="grid2 settings">
        <div className="settings-column">
          <section className="card settings-appearance">
            <CardHead title="Appearance" sub="Choose a workspace theme" />
            <Segmented label="Theme" value={state.theme} onChange={store.setTheme} options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }]} />
            <p className="muted small" style={{ marginTop: 10 }}>{state.theme === "dark" ? <Moon size={13} /> : <Sun size={13} />} Currently using the {state.theme} theme.</p>
          </section>

          <section className="card settings-day-boundary">
            <CardHead title="Day boundary" sub="A study day can start any half-hour from midnight to 08:00." />
            <DayStartSlider id="day-start" value={state.dayStartMinutes} onChange={store.setDayStartMinutes} />
            <p className="muted small day-start-help">Helpful to consider late night sessions in the current day, and start fresh in the morning.</p>
          </section>

          <section className="card settings-calendar">
            <CardHead title="Calendar preferences" sub="Calendar week layout and device time zone" />
            <label className="label">Week starts on</label>
            <Segmented label="Week starts on" value={state.weekStartsOn} onChange={store.updateWeekStart} options={[{ value: "monday", label: "Monday" }, { value: "sunday", label: "Sunday" }]} />
            <p className="muted small" style={{ marginTop: 12 }}>Time zone: <b>{timeZone}</b> (your browser’s local time zone)</p>
          </section>
        </div>

        <div className="settings-column">
          <section className="card settings-exam-date">
            <CardHead title="Exam countdown" sub="Counts down to midnight IST on this date" />
            <label className="label" htmlFor="exam-date">Exam date</label>
            <input id="exam-date" className="field" type="date" value={state.examDate} onChange={(e) => e.target.value && store.setExamDate(e.target.value)} />
            <p className="muted small" style={{ marginTop: 10 }}>{fmtDate(state.examDate, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · Asia/Kolkata.</p>
          </section>

          <section className="card settings-target">
            <CardHead title="Daily study target" sub="Used by planner and progress charts" />
            <StudyTargetSlider id="target-h" value={state.targetHours} onChange={store.setTargetHours} />
          </section>

          <section className="card settings-pomodoro">
            <CardHead title="Pomodoro default" sub="Focus duration for the Classic preset" />
            <label className="label" htmlFor="pomo-default">Focus minutes</label>
            <input id="pomo-default" className="field narrow" type="number" min={5} max={120} step={5} value={state.pomodoroMinutes} onChange={(e) => store.setPomodoroMinutes(+e.target.value || 25)} />
            <p className="muted small" style={{ marginTop: 10 }}>Deep and Sprint presets keep their own focus and break lengths.</p>
          </section>
        </div>
      </div>
      <ClassManager store={store} />
      <AccountSecurity user={user} state={state} meta={accountMeta} signOut={signOut} />
    </div>
  );
}
