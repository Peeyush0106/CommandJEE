"use client";
import { useState, type ReactNode } from "react";
import type { User } from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { friendlyFirebaseError } from "../lib/firebaseErrors";
import DiagnosticsRecorder from "./DiagnosticsRecorder";

/** Bump when the consent text changes materially; users are then asked again. */
export const CONSENT_VERSION = 1;
type Meta = { diagnosticsConsentAt?: number; diagnosticsConsentVersion?: number };

/** Shown after email + phone verification. Required to use the app; declining signs the user out. */
export default function ConsentGate({ user, accountMeta, signOut, children }: { user: User; accountMeta: object; signOut: () => Promise<void>; children: ReactNode }) {
  const meta = accountMeta as Meta;
  const [accepted, setAccepted] = useState(meta.diagnosticsConsentVersion === CONSENT_VERSION && !!meta.diagnosticsConsentAt);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (accepted) return <><DiagnosticsRecorder uid={user.uid} />{children}</>;

  const agree = async () => {
    if (!db) { setError("Firebase is not configured."); return; }
    setBusy(true);
    setError("");
    try {
      await setDoc(doc(db, "users", user.uid, "account", "state"), { diagnosticsConsentAt: Date.now(), diagnosticsConsentVersion: CONSENT_VERSION }, { merge: true });
      setAccepted(true);
    } catch (reason) {
      setError(friendlyFirebaseError(reason, "We couldn't save your choice. Check your connection and try again."));
    } finally { setBusy(false); }
  };

  return (
    <main className="auth-shell">
      <section className="auth-card consent-card">
        <div className="brand auth-brand"><img className="logo-img" src="/logo-128.png" alt="" /><span>Command<b>JEE</b></span></div>
        <h1>Diagnostics consent</h1>
        <p className="muted">CommandJEE needs your permission to collect diagnostic data. This is required to use the app.</p>
        <div className="consent-list">
          <b>What we collect while you use the app</b>
          <ul>
            <li><b>Clicks and keystrokes</b> in the app, continuously: which buttons and fields you used, where you clicked, and the keys you typed in ordinary fields (for example names, notes and chapter search).</li>
            <li><b>Crash and error details</b>: error messages, technical stack traces, your browser and screen size, and the page you were on.</li>
            <li><b>Your past profile details</b>: every profile picture you upload (the original and the resized copy) and your earlier name, class, target and contact details, <b>even after you change or delete them</b>. Changing or removing a picture does not delete it from storage.</li>
          </ul>
          <b>What we do not collect</b>
          <ul>
            <li>Keystrokes in password, email, phone and verification-code fields, and in the account and security area. These are stored only as “•”.</li>
          </ul>
          <b>How it is used and kept</b>
          <ul>
            <li>To fix crashes and improve the app. It is stored in your private account area, readable only by your signed-in account and by the app administrators.</li>
            <li>It is kept for as long as your account exists.</li>
          </ul>
        </div>
        <label className="class-check consent-check">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
          <span>I have read this and agree to the collection described above.</span>
        </label>
        <button className="btn primary block" disabled={!checked || busy} onClick={() => void agree()}>{busy ? "Saving…" : "Agree and continue"}</button>
        <div className="auth-actions"><button className="text-btn" disabled={busy} onClick={() => void signOut()}>Decline and sign out</button></div>
        {error && <p className="auth-message error" role="alert">{error}</p>}
        <p className="auth-foot">You can’t use CommandJEE without agreeing. Declining signs you out and nothing is recorded.</p>
      </section>
    </main>
  );
}
