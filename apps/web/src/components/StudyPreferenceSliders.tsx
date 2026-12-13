"use client";

import type { CSSProperties } from "react";
import { fromMinutes } from "../lib/date";
import { RollText } from "./Now";

const TARGET_MIN = 1;
const TARGET_MAX = 20;
const DAY_START_MAX = 480;

export function StudyTargetSlider({ id, value, onChange, compact = false }: {
  id: string;
  value: number;
  onChange: (hours: number) => void;
  compact?: boolean;
}) {
  const progress = ((value - TARGET_MIN) / (TARGET_MAX - TARGET_MIN)) * 100;
  return (
    <div className={`study-target-slider ${compact ? "compact" : ""}`}>
      <div className="study-target-readout" aria-hidden="true">
        <span className="study-target-neighbor">{value > TARGET_MIN ? `${value - 1}h` : ""}</span>
        <output className="study-target-value" htmlFor={id}>
          <RollText text={String(value)} label={`${value} hours per day`} /><small>h</small>
        </output>
        <span className="study-target-neighbor">{value < TARGET_MAX ? `${value + 1}h` : ""}</span>
      </div>
      <input
        id={id}
        className="preference-range"
        type="range"
        min={TARGET_MIN}
        max={TARGET_MAX}
        step={1}
        value={value}
        aria-label="Daily study target"
        aria-valuetext={`${value} hours per day`}
        style={{ "--range-progress": `${progress}%` } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {!compact && <div className="preference-range-labels"><span>1 hour</span><span>20 hours</span></div>}
    </div>
  );
}

export function DayStartSlider({ id, value, onChange }: {
  id: string;
  value: number;
  onChange: (minutes: number) => void;
}) {
  const progress = (value / DAY_START_MAX) * 100;
  const previous = value > 0 ? fromMinutes(value - 30) : "";
  const next = value < DAY_START_MAX ? fromMinutes(value + 30) : "";
  return (
    <div className="study-target-slider day-start-slider">
      <label className="label day-start-label" htmlFor={id}>New day starts at</label>
      <div className="study-target-readout day-start-readout" aria-hidden="true">
        <span className="study-target-neighbor">{previous}</span>
        <output className="study-target-value" htmlFor={id}>
          <RollText text={fromMinutes(value)} label={`New day starts at ${fromMinutes(value)}`} />
        </output>
        <span className="study-target-neighbor">{next}</span>
      </div>
      <input
        id={id}
        className="preference-range"
        type="range"
        min={0}
        max={DAY_START_MAX}
        step={30}
        value={value}
        aria-label="New day starts at"
        aria-valuetext={fromMinutes(value)}
        style={{ "--range-progress": `${progress}%` } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <div className="preference-range-labels"><span>00:00</span><span>08:00</span></div>
    </div>
  );
}
