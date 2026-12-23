"use client";
import { useEffect } from "react";
import { doc, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";

/**
 * Records clicks, keystrokes and errors for diagnostics. Mounted only after the user accepted the diagnostics consent.
 * Events are buffered and written in batches to users/{uid}/diagnostics (append-only, see firestore.rules).
 *
 * Sensitive fields are never recorded: keystrokes inside them are stored as "•" and their text is never read.
 * Add `data-no-capture` to any element to exclude it as well.
 */
const MASK = [
  'input[type="password"]', 'input[type="email"]', 'input[type="tel"]',
  'input[autocomplete*="password"]', 'input[autocomplete="one-time-code"]', 'input[autocomplete="username"]', 'input[autocomplete^="cc-"]',
  ".account-card", ".account-confirm", ".auth-card", "[data-no-capture]",
].join(",");

const MAX_BATCH = 250;
const FLUSH_MS = 30_000;
const MAX_BUFFER = 2000;
const MAX_ERRORS = 50;
type Ev = Record<string, string | number | boolean>;

const isMasked = (el: Element | null) => !!el?.closest(MASK);

function describe(el: Element | null, allowText: boolean): string {
  if (!el) return "";
  const e = el.closest("button,a,input,select,textarea,label,[role],[id]") ?? el;
  const parts = [e.tagName.toLowerCase()];
  if (e.id) parts.push(`#${e.id}`);
  const label = e.getAttribute("aria-label");
  if (label) parts.push(`[${label.slice(0, 40)}]`);
  else if (allowText && !(e instanceof HTMLInputElement) && !(e instanceof HTMLTextAreaElement) && !(e instanceof HTMLSelectElement)) {
    const text = (e.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
    if (text) parts.push(`"${text}"`);
  }
  return parts.join(" ").slice(0, 120);
}

export default function DiagnosticsRecorder({ uid }: { uid: string }) {
  useEffect(() => {
    if (!db) return;
    const firestore = db;
    const sid = crypto.randomUUID();
    const startedAt = Date.now();
    let seq = 0;
    let errors = 0;
    let flushing = false;
    let buf: Ev[] = [];

    const flush = async () => {
      if (flushing || !buf.length) return;
      flushing = true;
      const events = buf.slice(0, MAX_BATCH);
      try {
        await setDoc(doc(firestore, "users", uid, "diagnostics", `${sid}-${seq}`), {
          sid, seq, startedAt, savedAt: Date.now(),
          ua: navigator.userAgent.slice(0, 200), viewport: `${window.innerWidth}x${window.innerHeight}`,
          events,
        });
        buf = buf.slice(events.length);
        seq++;
      } catch { /* keep the buffer and retry on the next flush */ }
      finally { flushing = false; }
    };

    const push = (e: Ev) => {
      buf.push({ t: Date.now(), p: window.location.hash.slice(0, 60), ...e });
      if (buf.length > MAX_BUFFER) buf = buf.slice(-MAX_BUFFER);
      if (buf.length >= MAX_BATCH) void flush();
    };

    const onClick = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      push({ k: "click", x: Math.round(e.clientX), y: Math.round(e.clientY), el: describe(target, !isMasked(target)) });
    };
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      push({ k: "key", key: isMasked(target) ? "•" : e.key.slice(0, 20), el: describe(target, false) });
    };
    const onError = (e: ErrorEvent) => {
      if (errors++ >= MAX_ERRORS) return;
      push({ k: "error", msg: String(e.message).slice(0, 300), src: `${(e.filename || "").split("/").pop()}:${e.lineno}:${e.colno}`, stack: String(e.error?.stack ?? "").slice(0, 600) });
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      if (errors++ >= MAX_ERRORS) return;
      const r = e.reason;
      push({ k: "rejection", msg: String(r?.message ?? r).slice(0, 300), stack: String(r?.stack ?? "").slice(0, 600) });
    };
    const onHide = () => { if (document.visibilityState === "hidden") void flush(); };

    push({ k: "session", vw: window.innerWidth, vh: window.innerHeight });
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    const timer = window.setInterval(() => void flush(), FLUSH_MS);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      void flush();
    };
  }, [uid]);
  return null;
}
