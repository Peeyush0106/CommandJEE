"use client";
import { Award, BookCheck, Clock3, Flame, Timer, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { CardHead, Segmented } from "../ui";
import { useNow } from "../Now";
import { COUNTED_KINDS } from "../../lib/constants";
import { fmtMinutes, logicalDateAt } from "../../lib/date";
import { streak, totalStudied } from "../../lib/stats";
import PaceCard from "../PaceCard";
import ProfilePhotoEditor from "../ProfilePhotoEditor";
import PhoneNumberInput from "../PhoneNumberInput";
import { StudyTargetSlider } from "../StudyPreferenceSliders";
import { doc, setDoc } from "firebase/firestore";
import { db } from "../../lib/firebase";
import type { Profile as ProfileData, Store } from "../../lib/store";

export const initials = (name: string) => (name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "A");

export default function Profile({ store, uid, go }: { store: Store; uid: string; go: (p: string) => void }) {
  const { state } = store;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ProfileData>(state.profile);
  const [profileSaveError, setProfileSaveError] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  useEffect(() => { if (!editing) setDraft(state.profile); }, [editing, state.profile]);
  const now = useNow();
  const t0 = logicalDateAt(now, state.dayStartMinutes);
  const done = state.tasks.filter((t) => t.done);
  const studiedMin = totalStudied(state);
  const focusMin = state.focusLog.reduce((a, f) => a + f.minutes, 0);
  const best = state.mocks.length ? Math.max(...state.mocks.map((m) => m.p + m.c + m.m)) : null;
  const mastered = state.chapters.filter((c) => c.status === "mastery").length;
  const stats = [
    { Icon: Clock3, label: "Total study time", value: fmtMinutes(studiedMin) },
    { Icon: Flame, label: "Current streak", value: `${streak(state, t0)} days` },
    { Icon: BookCheck, label: "Chapters mastered", value: `${mastered}/${state.chapters.length}` },
    { Icon: Timer, label: "Pomodoros", value: `${state.focusLog.length} · ${fmtMinutes(focusMin)}` },
    { Icon: Award, label: "Blocks completed", value: done.length },
    { Icon: Trophy, label: "Best mock", value: best === null ? "—" : `${best}/300` },
  ];
  const saveAboutYou = async () => {
    setProfileSaving(true);
    setProfileSaveError("");
    const next = { name: draft.name, targetScore: draft.targetScore, studentClass: draft.studentClass, attempt: draft.attempt, secondaryEmail: draft.secondaryEmail, secondaryPhone: draft.secondaryPhone };
    const previous = { name: state.profile.name, targetScore: state.profile.targetScore, studentClass: state.profile.studentClass, attempt: state.profile.attempt, secondaryEmail: state.profile.secondaryEmail, secondaryPhone: state.profile.secondaryPhone };
    try {
      // The previous details are always kept (append-only) for app diagnostics.
      if (JSON.stringify(next) !== JSON.stringify(previous)) {
        if (!db) throw new Error("Firestore is unavailable to save profile history.");
        await setDoc(doc(db, "users", uid, "profileHistory", crypto.randomUUID()), { ...previous, replacedAt: Date.now() });
      }
      store.setProfile(next);
      setEditing(false);
    } catch (error) {
      setProfileSaveError(error instanceof Error ? error.message : "Couldn't save profile history. Your changes were not applied.");
    } finally {
      setProfileSaving(false);
    }
  };
  return (
    <div className="stack">
      <section className="card profile-head">
        <ProfilePhotoEditor uid={uid} name={state.profile.name} photoDataUrl={state.profile.photoDataUrl} photoStoragePath={state.profile.photoStoragePath} size="xl" showHint={false} stackActions onSave={(photoDataUrl, photoStoragePath) => store.setProfile({ photoDataUrl, photoStoragePath })} />
        <div className="grow">
          <div className="eyebrow">Your profile</div>
          <h2>{state.profile.name}</h2>
          <p className="muted">{state.profile.studentClass || "Your class"}</p>
        </div>
        <button className="btn" onClick={() => go("settings")}>Account &amp; settings</button>
      </section>

      <div className="grid-auto stats">
        {stats.map(({ Icon, label, value }) => (
          <div className="card kpi static" key={label}><div className="kpi-top"><span>{label}</span><Icon size={16} /></div><div className="kpi-value sm">{value}</div></div>
        ))}
      </div>

      <PaceCard state={state} title="All time · planned vs actual" showEmpty />

      <div className="grid2">
        <section className="card">
          <CardHead title="About you" sub="Shown in the profile menu" right={editing ? <span className="profile-edit-actions"><button className="btn sm" disabled={profileSaving} onClick={() => { setDraft(state.profile); setEditing(false); }}>Discard</button><button className="btn sm primary" disabled={profileSaving} onClick={() => void saveAboutYou()}>{profileSaving ? "Saving…" : "Save"}</button></span> : <button className="btn sm" onClick={() => { setDraft(state.profile); setEditing(true); }}>Edit</button>} />
          {profileSaveError && <p className="auth-message error" role="alert">{profileSaveError}</p>}
          <div className="form-grid">
            <div className="span"><h3>Extra contact details</h3>
              <label className="label" htmlFor="p-secondary-email">Secondary email</label><input id="p-secondary-email" className="field" type="email" disabled={!editing} value={draft.secondaryEmail} onChange={(e) => setDraft((current) => ({ ...current, secondaryEmail: e.target.value }))} />
              <PhoneNumberInput id="p-secondary-phone" numberLabel="Secondary phone (optional)" value={draft.secondaryPhone} onChange={(secondaryPhone) => setDraft((current) => ({ ...current, secondaryPhone }))} disabled={!editing} />
            </div>
            <div className="span"><label className="label" htmlFor="p-name">Display name</label>
              <input id="p-name" className="field" disabled={!editing} value={draft.name} maxLength={40} onChange={(e) => setDraft((current) => ({ ...current, name: e.target.value }))} /></div>
            <div className="span"><label className="label" htmlFor="p-score">Target score / percentile <span className="muted">(optional)</span></label>
              <input id="p-score" className="field" disabled={!editing} placeholder="e.g. 99.5 percentile" maxLength={40} value={draft.targetScore} onChange={(e) => setDraft((current) => ({ ...current, targetScore: e.target.value }))} /></div>
            <div><label className="label" htmlFor="p-class">Current class</label><select id="p-class" className="field" disabled={!editing} value={draft.studentClass} onChange={(e) => setDraft((current) => ({ ...current, studentClass: e.target.value }))}><option value="">Choose one</option><option>Class 11</option><option>Class 12</option><option>Dropper</option><option>Other</option></select></div>
            <div><label className="label" htmlFor="p-attempt">Exam attempt</label><select id="p-attempt" className="field" disabled={!editing} value={draft.attempt} onChange={(e) => setDraft((current) => ({ ...current, attempt: e.target.value }))}><option value="">Choose one</option><option>JEE Main</option><option>JEE Advanced</option><option>Both</option></select></div>
          </div>
          <p className="muted small" style={{ marginTop: 14 }}>Previous profile details and pictures (originals and resized copies) are kept privately for app diagnostics, as agreed in the diagnostics consent.</p>
        </section>
        <section className="card">
          <CardHead title="Preferences" sub="Quick access — more in Settings" />
          <label className="label">Theme</label>
          <Segmented label="Theme" value={state.theme} onChange={store.setTheme} options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }]} />
          <label className="label" style={{ marginTop: 16 }} htmlFor="p-target">Daily study target</label>
          <StudyTargetSlider id="p-target" value={state.targetHours} onChange={store.setTargetHours} />
          <p style={{ marginTop: 16 }}><button className="text-btn" onClick={() => go("settings")}>Open all settings</button></p>
        </section>
      </div>
      <p className="muted small">Your profile and progress are synced to your private Firebase account. Use Account &amp; settings to sign out or request an export.</p>
    </div>
  );
}
