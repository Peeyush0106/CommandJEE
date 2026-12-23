"use client";
import { useMemo, useState } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, Pencil, Trash2 } from "lucide-react";
import { CardHead, EmptyState } from "../ui";
import PaceCard from "../PaceCard";
import { KIND_COLOR, KIND_LABEL, SUBJECT_SHORT, type TaskKind } from "../../lib/constants";
import { classesForLogicalDay, endTime, fmtDate, fmtMinutes, logicalDateAt, pad, tasksByLogicalDay, toISO, toMinutes } from "../../lib/date";
import { focusByTask } from "../../lib/stats";
import type { FocusEntry, Store } from "../../lib/store";

const FREE_COLOR = "#2dd4bf";

type Row = {
  key: string; kind: "task" | "class" | "focus"; id: string; title: string; time: string; minutes: number; subject: string;
  done: boolean; color: string; offset: number; logged?: boolean; focus?: FocusEntry;
};

export default function CalendarPage({ store, addBlock, onDelete, onEdit, onLogFocus }: {
  store: Store; addBlock: (date?: string) => void; onDelete: (id: string) => void;
  /** Open the edit dialog for a study block or log. */
  onEdit: (id: string) => void;
  /** Turn a free focus session into a study log. */
  onLogFocus: (f: FocusEntry) => void;
}) {
  const { tasks, classes, focusLog, dayStartMinutes, weekStartsOn } = store.state;
  const t0 = logicalDateAt(new Date(), dayStartMinutes);
  const [month, setMonth] = useState(() => new Date(Number(t0.slice(0, 4)), Number(t0.slice(5, 7)) - 1, 1));
  const [selected, setSelected] = useState(t0);

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const lead = weekStartsOn === "monday" ? (first.getDay() + 6) % 7 : first.getDay();
    return [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => toISO(new Date(month.getFullYear(), month.getMonth(), i + 1)))] as (string | null)[];
  }, [month, weekStartsOn]);
  const fromDate = (date: string) => new Date(`${date}T00:00:00`);
  const byDate = useMemo(() => tasksByLogicalDay(tasks, dayStartMinutes), [tasks, dayStartMinutes]);
  const studied = useMemo(() => focusByTask(store.state), [store.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const goToday = () => { const n = new Date(); const date = logicalDateAt(n, dayStartMinutes); setMonth(new Date(fromDate(date).getFullYear(), fromDate(date).getMonth(), 1)); setSelected(date); };
  const offsetOf = (time: string, explicit?: number) => explicit ?? (toMinutes(time) - dayStartMinutes + 1440) % 1440;

  /** Everything on a day: blocks (edit by clicking), recurring classes, and free focus sessions (no linked task). */
  const rowsFor = (iso: string): Row[] => {
    const out: Row[] = [];
    for (const t of byDate.get(iso) ?? []) out.push({ key: t.id, kind: "task", id: t.id, title: t.title, time: t.time, minutes: t.minutes, subject: t.subject, done: t.done, color: KIND_COLOR[t.kind as TaskKind], offset: offsetOf(t.time, t.dayOffsetMinutes), logged: t.logged });
    for (const c of classesForLogicalDay(classes, iso, dayStartMinutes)) out.push({ key: c.id, kind: "class", id: c.id, title: c.title, time: c.time, minutes: c.minutes, subject: c.subject, done: false, color: KIND_COLOR.coaching, offset: offsetOf(c.time) });
    for (const f of focusLog) {
      if (f.date !== iso || f.taskId) continue;
      const d = new Date(f.startedAt ?? f.at - f.minutes * 60_000);
      const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
      out.push({ key: `focus-${f.id}`, kind: "focus", id: f.id, title: f.title ?? "Free focus session", time, minutes: f.minutes, subject: "Pomodoro", done: true, color: FREE_COLOR, offset: offsetOf(time), focus: f });
    }
    return out.sort((a, b) => a.offset - b.offset);
  };

  const dayRows = rowsFor(selected);
  const monthPrefix = `${month.getFullYear()}-${pad(month.getMonth() + 1)}`;
  const monthCount = [...byDate.entries()].filter(([date]) => date.startsWith(monthPrefix)).reduce((count, [, list]) => count + list.length, 0)
    + cells.filter((date): date is string => date !== null && date.startsWith(monthPrefix)).reduce((count, date) => count + classesForLogicalDay(classes, date, dayStartMinutes).length, 0);
  const weekDays = weekStartsOn === "monday" ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div className="cal-layout">
      <section className="card">
        <CardHead title={month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })} sub={`${monthCount} block${monthCount === 1 ? "" : "s"} this month`}
          right={<div className="row">
            <button className="icon-btn bordered" aria-label="Previous month" onClick={() => shift(-1)}><ChevronLeft size={16} /></button>
            <button className="btn sm" onClick={goToday}>Today</button>
            <button className="icon-btn bordered" aria-label="Next month" onClick={() => shift(1)}><ChevronRight size={16} /></button>
          </div>} />
        <div className="cal-grid" role="grid" aria-label="Month calendar">
          {weekDays.map((d) => <div className="cal-dow" key={d}>{d}</div>)}
          {cells.map((iso, i) => {
            if (!iso) return <div key={`b${i}`} className="cal-cell blank" />;
            const list = rowsFor(iso);
            return (
              <button key={iso} type="button" className={`cal-cell ${iso === t0 ? "today" : ""} ${iso === selected ? "selected" : ""}`} onClick={() => setSelected(iso)} onDoubleClick={() => addBlock(iso)}
                aria-label={`${fmtDate(iso)}, ${list.length} item${list.length === 1 ? "" : "s"}`} aria-pressed={iso === selected}>
                <span className="cal-num">{Number(iso.slice(8))}</span>
                <span className="cal-events">
                  {list.slice(0, 2).map((t) => <span key={t.key} className={`cal-event ${t.done ? "done" : ""}`} style={{ "--k": t.color } as React.CSSProperties}>{t.time} {t.title}</span>)}
                  {list.length > 2 && <span className="cal-more">+{list.length - 2} more</span>}
                </span>
                {list.length > 0 && <span className="cal-dots">{list.slice(0, 4).map((t) => <i key={t.key} style={{ background: t.color }} />)}</span>}
              </button>
            );
          })}
        </div>
        <div className="cal-legend">{(Object.keys(KIND_LABEL) as TaskKind[]).map((k) => <span key={k}><i style={{ background: KIND_COLOR[k] }} />{KIND_LABEL[k]}</span>)}<span><i style={{ background: FREE_COLOR }} />Free focus</span><span className="muted">Tip: double-click a day to add a block</span></div>
      </section>

      <aside className="card day-panel">
        <CardHead title={fmtDate(selected, { weekday: "long" })} sub={fmtDate(selected, { day: "numeric", month: "long", year: "numeric" })} />
        <button className="btn primary block" onClick={() => addBlock(selected)}><CalendarPlus size={15} /> Add block on this day</button>
        <PaceCard state={store.state} from={selected} to={selected} title="This day · planned vs actual" />
        {dayRows.length ? (
          <div className="list">
            {dayRows.map((t) => t.kind === "class" ? (
              <div className="row-item" key={t.key}><i className="dot lg" style={{ background: t.color }} /><div className="grow"><b>{t.title}</b><div className="muted small">{t.time}–{endTime(t.time, t.minutes)} · {fmtMinutes(t.minutes)} · {t.subject}</div></div><span className="badge">Recurring class</span></div>
            ) : t.kind === "focus" ? (
              <div className="row-item" key={t.key}>
                <i className="dot lg" style={{ background: t.color }} />
                <div className="grow"><b>{t.title}</b><div className="muted small">{t.time}–{endTime(t.time, t.minutes)} · {fmtMinutes(t.minutes)} · Pomodoro</div></div>
                <button className="btn sm" onClick={() => onLogFocus(t.focus!)}>Log as task</button>
              </div>
            ) : (
              <div className="row-item" key={t.key}>
                <input type="checkbox" className="check" aria-label={`Mark “${t.title}” done`} checked={t.done} onChange={() => store.toggleTask(t.id)} />
                <button type="button" className="row-main" onClick={() => onEdit(t.id)} aria-label={`Edit ${t.title}`} title="Click to edit">
                  <b className={t.done ? "struck" : ""}>{t.title}<Pencil size={12} className="row-edit-hint" aria-hidden /></b>
                  <span className="muted small"><i className="dot" style={{ background: t.color }} />{t.time}–{endTime(t.time, t.minutes)} · {fmtMinutes(t.minutes)} · {SUBJECT_SHORT[t.subject] ?? t.subject}
                    {studied.get(t.id) !== undefined && <> · studied {fmtMinutes(studied.get(t.id)!)}</>}{t.logged && <> · <em className="logged-tag">Logged</em></>}</span>
                </button>
                <button className="icon-btn" aria-label={`Delete ${t.title}`} onClick={() => onDelete(t.id)}><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        ) : <EmptyState title="Nothing scheduled">Pick another day or add a block.</EmptyState>}
      </aside>
    </div>
  );
}
