"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, linkWithPhoneNumber, RecaptchaVerifier,
  onAuthStateChanged, reauthenticateWithCredential, reload, sendEmailVerification,
  sendPasswordResetEmail, signInWithEmailAndPassword, signOut, type User,
} from "firebase/auth";
import { Check, Circle } from "lucide-react";
import { isValidPhoneNumber } from "libphonenumber-js";
import { deleteDoc, doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db, firebaseReady } from "../lib/firebase";
import { friendlyFirebaseError } from "../lib/firebaseErrors";
import PhoneNumberInput from "./PhoneNumberInput";

type AccountMeta = {
  deletionRequestedAt?: number;
  exportRequestedAt?: number;
  exportAvailableAt?: number;
  exportLastAt?: number;
  exportDownloadedAt?: number;
};
type AuthGateProps = { children: (props: { user: User; accountMeta: AccountMeta; notice: string; signOut: () => Promise<void> }) => ReactNode };
const GRACE_PERIOD = 30 * 24 * 60 * 60 * 1000;
// Local demo OTP only. Production builds keep using Firebase Phone Auth.
const DEMO_PHONE_OTP_ENABLED = process.env.NODE_ENV !== "production";
const DEMO_PHONE_OTP = "010101";
const demoPhoneVerifiedKey = (uid: string) => `commandjee.demo-phone-verified.${uid}`;
const PASSWORD_REQUIREMENTS = [
  { label: "At least 8 characters", test: (value: string) => value.length >= 8 },
  { label: "One uppercase letter (A–Z)", test: (value: string) => /[A-Z]/.test(value) },
  { label: "One lowercase letter (a–z)", test: (value: string) => /[a-z]/.test(value) },
  { label: "One number (0–9)", test: (value: string) => /\d/.test(value) },
  { label: "One special character (for example, ! or #)", test: (value: string) => /[^A-Za-z0-9]/.test(value) },
  { label: "No spaces", test: (value: string) => !/\s/.test(value) },
];

export default function AuthGate({ children }: AuthGateProps) {
  const [user, setUser] = useState<User | null>(null);
  const [accountMeta, setAccountMeta] = useState<AccountMeta>({});
  const [checking, setChecking] = useState(true);
  const [mode, setMode] = useState<"sign-in" | "sign-up" | "reset">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSpaceNotice, setPasswordSpaceNotice] = useState(false);
  const [signupPhone, setSignupPhone] = useState("");
  const [phoneToVerify, setPhoneToVerify] = useState("");
  const [phoneCode, setPhoneCode] = useState("");
  const [phoneCodeSent, setPhoneCodeSent] = useState(false);
  const [demoPhoneVerified, setDemoPhoneVerified] = useState(false);
  const [demoCaptchaPassed, setDemoCaptchaPassed] = useState(false);
  const [deletionPassword, setDeletionPassword] = useState("");
  const [deletionEmail, setDeletionEmail] = useState("");
  const [deletionPhrase, setDeletionPhrase] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [working, setWorking] = useState(false);
  const [, forceAuthRefresh] = useState(0);
  const recaptcha = useRef<RecaptchaVerifier | null>(null);
  const passwordRequirementsMet = PASSWORD_REQUIREMENTS.filter(({ test }) => test(password)).length;
  const isStrongPassword = passwordRequirementsMet === PASSWORD_REQUIREMENTS.length;
  const passwordsMatch = Boolean(confirmPassword) && password === confirmPassword;
  const passwordStrength = passwordRequirementsMet === PASSWORD_REQUIREMENTS.length
    ? "Strong"
    : passwordRequirementsMet >= 3 ? "Fair" : "Weak";
  const preventPasswordSpace = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === " ") {
      event.preventDefault();
      setPasswordSpaceNotice(true);
    }
  };
  const updatePassword = (value: string, setValue: (next: string) => void) => {
    if (/\s/.test(value)) {
      setPasswordSpaceNotice(true);
      setValue(value.replace(/\s/g, ""));
      return;
    }
    setValue(value);
  };

  useEffect(() => () => recaptcha.current?.clear(), []);

  useEffect(() => {
    const firestore = db;
    if (!auth || !firestore) { setChecking(false); return; }
    const unsubscribe = onAuthStateChanged(auth, (next) => {
      void (async () => {
        setChecking(true);
        setError("");
        setUser(next);
        if (!next) {
          setAccountMeta({});
          setPhoneCodeSent(false);
          setPhoneCode("");
          setDemoPhoneVerified(false);
          setDemoCaptchaPassed(false);
          setChecking(false);
          return;
        }
        setDemoPhoneVerified(DEMO_PHONE_OTP_ENABLED && window.localStorage.getItem(demoPhoneVerifiedKey(next.uid)) === "true");
        setDemoCaptchaPassed(false);
        try {
          if (!next.emailVerified) await reload(next);
          // Firestore rules use the email_verified token claim. Refresh it even
          // when the local User object already reports the email as verified.
          await next.getIdToken(true);
          if (!next.emailVerified) {
            setAccountMeta({});
            setChecking(false);
            return;
          }
          const pendingPhone = typeof window !== "undefined"
            ? window.sessionStorage.getItem(`commandjee.pending-phone.${next.uid}`)
              ?? (next.email ? window.sessionStorage.getItem(`commandjee.pending-phone.${next.email.toLowerCase()}`) : null)
            : null;
          if (pendingPhone) {
            window.sessionStorage.setItem(`commandjee.pending-phone.${next.uid}`, pendingPhone);
            if (next.email) window.sessionStorage.removeItem(`commandjee.pending-phone.${next.email.toLowerCase()}`);
          }
          setPhoneToVerify(next.phoneNumber ?? pendingPhone ?? "");
          const metaRef = doc(firestore, "users", next.uid, "account", "state");
          const snapshot = await getDoc(metaRef);
          const meta = snapshot.exists() ? snapshot.data() as AccountMeta : {};
          if (meta.deletionRequestedAt) {
            if (Date.now() - meta.deletionRequestedAt < GRACE_PERIOD) {
              await setDoc(metaRef, { deletionRequestedAt: null }, { merge: true });
              setAccountMeta({ ...meta, deletionRequestedAt: undefined });
              setNotice("Welcome back. Your pending account deletion was automatically canceled.");
            } else {
              setAccountMeta(meta);
            }
          } else {
            setAccountMeta(meta);
          }
        } catch (reason) {
          setError(friendlyFirebaseError(reason, "We couldn't load your account details. Check your connection and try again."));
        }
        setChecking(false);
      })();
    }, (reason) => {
      setError(friendlyFirebaseError(reason, "We couldn't check your sign-in status. Refresh the page and try again."));
      setChecking(false);
    });
    return unsubscribe;
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!auth) return;
    if (mode === "sign-up" && !isStrongPassword) {
      setError("Your password doesn't meet all the listed requirements. Spaces are not allowed.");
      return;
    }
    if (mode === "sign-up" && password !== confirmPassword) {
      setError("The passwords don't match. Enter the same password in both fields.");
      return;
    }
    if (mode === "sign-up" && !isValidPhoneNumber(signupPhone.trim())) {
      setError("Choose a country code and enter a valid phone number.");
      return;
    }
    setWorking(true);
    setError("");
    setNotice("");
    try {
      if (mode === "sign-up") {
        window.sessionStorage.setItem(`commandjee.pending-phone.${email.trim().toLowerCase()}`, signupPhone.trim());
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        window.sessionStorage.removeItem(`commandjee.pending-phone.${email.trim().toLowerCase()}`);
        window.sessionStorage.setItem(`commandjee.pending-phone.${credential.user.uid}`, signupPhone.trim());
        await sendEmailVerification(credential.user);
        setNotice("Account created. Verify your email, then we'll send a code to verify your phone number.");
      } else if (mode === "reset") {
        await sendPasswordResetEmail(auth, email.trim());
        setNotice("Password reset email sent. Check your inbox.");
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (reason) {
      setError(friendlyFirebaseError(reason, "We couldn't complete that request. Check your details and try again."));
    } finally {
      if (mode === "sign-up") window.sessionStorage.removeItem(`commandjee.pending-phone.${email.trim().toLowerCase()}`);
      setWorking(false);
    }
  };

  const verifyEmail = async () => {
    if (!user) return;
    setWorking(true);
    setError("");
    try {
      await reload(user);
      await user.getIdToken(true);
      if (!user.emailVerified) {
        setError("Your email hasn't been verified yet. Open the link we emailed you, then check again.");
        return;
      }
      const pendingPhone = window.sessionStorage.getItem(`commandjee.pending-phone.${user.uid}`);
      setPhoneToVerify(user.phoneNumber ?? pendingPhone ?? "");
      forceAuthRefresh((n) => n + 1);
    } catch (reason) {
      setError(friendlyFirebaseError(reason, "We couldn't check your email verification. Try again."));
    } finally {
      setWorking(false);
    }
  };

  const signOutUser = async () => {
    if (!auth) return;
    try { await signOut(auth); }
    catch (reason) { setError(friendlyFirebaseError(reason, "We couldn't sign you out. Try again.")); }
  };

  const sendPhoneCode = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!auth || !user) return;
    const phone = phoneToVerify.trim();
    if (!isValidPhoneNumber(phone)) {
      setError("Choose a country code and enter a valid phone number.");
      return;
    }
    setWorking(true);
    setError("");
    setNotice("");
    try {
      recaptcha.current?.clear();
      recaptcha.current = new RecaptchaVerifier(auth, "phone-recaptcha", { size: "normal" });
      if (DEMO_PHONE_OTP_ENABLED) {
        await recaptcha.current.verify();
        setPhoneToVerify(phone);
        setPhoneCode(DEMO_PHONE_OTP);
        setDemoCaptchaPassed(true);
        setPhoneCodeSent(true);
        setNotice("Demo mode: no SMS was sent. Enter the test code 010101.");
        return;
      }
      const confirmation = await linkWithPhoneNumber(user, phone, recaptcha.current);
      setPhoneToVerify(phone);
      setPhoneCodeSent(true);
      setNotice(`A verification code was sent to ${phone}. Enter it below.`);
      window.sessionStorage.setItem(`commandjee.pending-phone.${user.uid}`, phone);
      phoneConfirmation.current = confirmation;
    } catch (reason) {
      const code = reason && typeof reason === "object" && "code" in reason && typeof reason.code === "string" ? reason.code : "";
      setError(code === "auth/operation-not-allowed" || code === "auth/admin-restricted-operation"
        ? "Phone verification is disabled for this Firebase project. In Firebase Console, open Authentication → Sign-in method (or Providers) → Phone and enable it. Also add this site under Authentication → Settings → Authorized domains, then retry."
        : friendlyFirebaseError(reason, "We couldn't send a verification code. Check the number and try again."));
      recaptcha.current?.clear();
      recaptcha.current = null;
    } finally { setWorking(false); }
  };

  const phoneConfirmation = useRef<import("firebase/auth").ConfirmationResult | null>(null);
  const confirmPhoneCode = async (event: React.FormEvent) => {
    event.preventDefault();
    if (DEMO_PHONE_OTP_ENABLED) {
      if (!demoCaptchaPassed) {
        setError("Complete the CAPTCHA before entering the demo code.");
        return;
      }
      if (phoneCode.trim() !== DEMO_PHONE_OTP) {
        setError("That demo code is incorrect. Enter 010101.");
        return;
      }
      window.localStorage.setItem(demoPhoneVerifiedKey(user.uid), "true");
      setDemoPhoneVerified(true);
      setPhoneCodeSent(false);
      setPhoneCode("");
      setDemoCaptchaPassed(false);
      recaptcha.current?.clear();
      recaptcha.current = null;
      setNotice("");
      return;
    }
    if (!user || !phoneConfirmation.current) {
      setError("Your verification session has expired. Request a new code.");
      setPhoneCodeSent(false);
      return;
    }
    setWorking(true);
    setError("");
    setNotice("");
    try {
      const result = await phoneConfirmation.current.confirm(phoneCode.trim());
      await reload(result.user);
      setUser(result.user);
      window.sessionStorage.removeItem(`commandjee.pending-phone.${user.uid}`);
      phoneConfirmation.current = null;
      recaptcha.current?.clear();
      recaptcha.current = null;
      setPhoneCodeSent(false);
      setPhoneCode("");
      setNotice("Phone number verified. Your account is ready.");
      forceAuthRefresh((n) => n + 1);
    } catch (reason) {
      setError(friendlyFirebaseError(reason, "We couldn't verify that code. Check it or request a new one."));
    } finally { setWorking(false); }
  };

  const finishExpiredDeletion = async (event: React.FormEvent) => {
    event.preventDefault();
    const firestore = db;
    if (!user || !auth || !firestore || !user.email) return;
    if (deletionEmail.trim().toLowerCase() !== user.email.toLowerCase()) {
      setError("Enter the email address for this account.");
      return;
    }
    if (deletionPhrase !== `DELETE ${user.email}`) {
      setError(`Type DELETE ${user.email} exactly to continue.`);
      return;
    }
    setWorking(true);
    setError("");
    try {
      const credential = EmailAuthProvider.credential(deletionEmail.trim(), deletionPassword);
      await reauthenticateWithCredential(user, credential);
      await deleteDoc(doc(firestore, "users", user.uid, "workspace", "state"));
      await deleteDoc(doc(firestore, "users", user.uid, "account", "state"));
      await deleteUser(user);
    } catch (reason) {
      setError(friendlyFirebaseError(reason, "We couldn't finish deleting your account. Sign in again and retry."));
    } finally {
      setWorking(false);
    }
  };

  if (checking) return <div className="splash" aria-busy="true"><img className="logo-img lg" src="/logo.png" alt="CommandJEE" /></div>;
  if (!firebaseReady || !auth || !db) return (
    <AuthShell>
      <h1>Connect your Firebase project</h1>
      <p className="muted">Copy the Firebase web settings in <code>apps/web/.env.example</code> to <code>apps/web/.env.local</code>, then restart the dev server.</p>
    </AuthShell>
  );
  if (user?.emailVerified && accountMeta.deletionRequestedAt && Date.now() - accountMeta.deletionRequestedAt >= GRACE_PERIOD) return (
    <AuthShell>
      <h1>Account deletion is ready</h1>
      <p className="muted">The 30-day recovery period has ended. Re-enter your password to remove your CommandJEE data and account.</p>
      <form className="auth-form" onSubmit={finishExpiredDeletion}>
        <label className="label" htmlFor="delete-email">Account email</label>
        <input id="delete-email" className="field" type="email" autoComplete="email" required value={deletionEmail} onChange={(e) => setDeletionEmail(e.target.value)} />
        <label className="label" htmlFor="delete-password">Email password</label>
        <input id="delete-password" className="field" type="password" autoComplete="current-password" required value={deletionPassword} onChange={(e) => setDeletionPassword(e.target.value)} />
        <label className="label" htmlFor="delete-confirmation">Type <code className="confirm-phrase">DELETE {user.email}</code></label>
        <input id="delete-confirmation" className="field" required value={deletionPhrase} onChange={(e) => setDeletionPhrase(e.target.value)} />
        <button className="btn danger block" disabled={working || !deletionEmail.trim() || !deletionPassword || !deletionPhrase}>{working ? "Removing account…" : "Permanently delete account"}</button>
      </form>
      <AuthMessage error={error} />
      <button className="text-btn" onClick={() => void signOutUser()}>Sign out</button>
    </AuthShell>
  );
  if (user && !user.emailVerified) return (
    <AuthShell>
      <h1>Verify your email</h1>
      <p className="muted">We sent a verification link to <b>{user.email}</b>. Your study data stays locked until you verify it.</p>
      <div className="auth-actions">
        <button className="btn primary" disabled={working} onClick={() => void verifyEmail()}>{working ? "Checking…" : "I’ve verified my email"}</button>
        <button className="btn" disabled={working} onClick={() => { setWorking(true); void sendEmailVerification(user).then(() => setNotice("Verification email sent again. Check your inbox and spam folder.")).catch((reason: unknown) => setError(friendlyFirebaseError(reason, "We couldn't resend the verification email. Try again."))).finally(() => setWorking(false)); }}>Resend email</button>
        <button className="text-btn" onClick={() => void signOutUser()}>Sign out</button>
      </div>
      <AuthMessage error={error} notice={notice} />
    </AuthShell>
  );
  if (user && !user.phoneNumber && !demoPhoneVerified) return (
    <AuthShell>
      <h1>Verify your phone number</h1>
      <p className="muted">Email verified. Phone verification is also required before setup can continue.{DEMO_PHONE_OTP_ENABLED ? " Demo mode uses a local test code; no SMS is sent." : " SMS may incur charges from Firebase or your carrier."}</p>
      {!phoneCodeSent ? (
        <form className="auth-form" onSubmit={(event) => void sendPhoneCode(event)}>
          <PhoneNumberInput id="signup-phone-verify" value={phoneToVerify} onChange={setPhoneToVerify} required />
          <div id="phone-recaptcha" />
          <button className="btn primary block" disabled={working || !phoneToVerify.trim()}>{working ? (DEMO_PHONE_OTP_ENABLED ? "Checking CAPTCHA…" : "Sending code…") : (DEMO_PHONE_OTP_ENABLED ? "Continue to demo code" : "Send verification code")}</button>
        </form>
      ) : (
        <form className="auth-form" onSubmit={(event) => void confirmPhoneCode(event)}>
          <p className="muted">{DEMO_PHONE_OTP_ENABLED ? <>Enter the demo code for <b>{phoneToVerify}</b>. Use <code>010101</code>.</> : <>Enter the SMS code sent to <b>{phoneToVerify}</b>.</>}</p>
          <label className="label" htmlFor="phone-code">Verification code</label>
          <input id="phone-code" className="field" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={phoneCode} onChange={(e) => setPhoneCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
          <button className="btn primary block" disabled={working || phoneCode.length < 6}>{working ? "Verifying…" : "Verify phone number"}</button>
          <button type="button" className="text-btn" disabled={working} onClick={() => { phoneConfirmation.current = null; recaptcha.current?.clear(); recaptcha.current = null; setPhoneCodeSent(false); setPhoneCode(""); setDemoCaptchaPassed(false); setError(""); }}>Use a different number or resend code</button>
        </form>
      )}
      <AuthMessage error={error} notice={notice} />
      <button className="text-btn" onClick={() => void signOutUser()}>Sign out</button>
    </AuthShell>
  );
  if (user) return <>{children({ user, accountMeta, notice, signOut: signOutUser })}</>;

  return (
    <AuthShell>
      <h1>{mode === "sign-up" ? "Create your account" : mode === "reset" ? "Reset your password" : "Welcome back"}</h1>
      <p className="muted">{mode === "sign-up" ? "Create a private workspace. Verify both your email and phone to finish account setup." : mode === "reset" ? "We'll email you a secure password reset link." : "Sign in to your private CommandJEE workspace. Each account’s study data is kept separate."}</p>
      {mode === "sign-up" ? <form key="sign-up" className="auth-form" onSubmit={(event) => void submit(event)}>
        <label className="label" htmlFor="signup-email">Email address</label>
        <input id="signup-email" name="signup-username" className="field" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <PhoneNumberInput id="signup-phone" value={signupPhone} onChange={setSignupPhone} required />
        <p className="muted small">A text message will be sent to verify this number. Firebase or your carrier may charge for SMS.</p>
        <label className="label" htmlFor="signup-password">Password</label>
        <input id="signup-password" name="signup-new-password" className="field" type="password" minLength={8} autoComplete="new-password" aria-describedby="password-strength password-requirements" aria-invalid={Boolean(password) && !isStrongPassword} required value={password} onKeyDown={preventPasswordSpace} onChange={(e) => updatePassword(e.target.value, setPassword)} />
        {passwordSpaceNotice && <p className="password-space-notice" role="status">Spaces aren’t allowed in passwords. Spaces pasted into this field are removed automatically.</p>}
        <div className={`password-strength ${password ? `is-${passwordStrength.toLowerCase()}` : ""}`} id="password-strength" aria-live="polite">
          <div className="password-strength-heading"><span>Password strength</span><b>{password ? passwordStrength : "Not entered"}</b></div>
          <div className="password-strength-track" role="meter" aria-label="Password strength" aria-valuemin={0} aria-valuemax={PASSWORD_REQUIREMENTS.length} aria-valuenow={passwordRequirementsMet}>
            {PASSWORD_REQUIREMENTS.map(({ label }, index) => <span key={label} className={index < passwordRequirementsMet ? "on" : ""} />)}
          </div>
        </div>
        <ul className="password-requirements" id="password-requirements" aria-label="Password requirements">
          {PASSWORD_REQUIREMENTS.map(({ label, test }) => {
            const met = test(password);
            const Icon = met ? Check : Circle;
            return <li key={label} className={met ? "met" : ""}><Icon size={14} aria-hidden="true" />{label}</li>;
          })}
        </ul>
        <label className="label" htmlFor="signup-password-confirm">Confirm password</label>
        <input id="signup-password-confirm" name="signup-confirm-password" className="field" type="password" autoComplete="new-password" aria-describedby={confirmPassword ? "password-match" : undefined} aria-invalid={Boolean(confirmPassword) && !passwordsMatch} required value={confirmPassword} onKeyDown={preventPasswordSpace} onChange={(e) => updatePassword(e.target.value, setConfirmPassword)} />
        {confirmPassword && <p className={`password-match ${passwordsMatch ? "met" : ""}`} id="password-match" role="status">{passwordsMatch ? "Passwords match." : "Passwords don't match yet."}</p>}
        <button className="btn primary block" disabled={working || !isStrongPassword || !passwordsMatch}>{working ? "Creating account…" : "Create account"}</button>
      </form> : <form key={mode} className="auth-form" onSubmit={(event) => void submit(event)}>
        <label className="label" htmlFor={`${mode}-email`}>Email</label>
        <input id={`${mode}-email`} name="username" className="field" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        {mode === "sign-in" && <>
          <label className="label" htmlFor="signin-password">Password</label>
          <input id="signin-password" name="password" className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </>}
        <button className="btn primary block" disabled={working}>{working ? "Please wait…" : mode === "reset" ? "Send reset link" : "Sign in"}</button>
      </form>}
      <AuthMessage error={error} notice={notice} />
      <div className="auth-actions">
        {mode === "sign-in" && <button className="text-btn" onClick={() => { setError(""); setNotice(""); setEmail(""); setPassword(""); setMode("reset"); }}>Forgot password?</button>}
        {mode !== "reset" && <button className="text-btn" onClick={() => { setError(""); setNotice(""); setEmail(""); setPassword(""); setConfirmPassword(""); setSignupPhone(""); setMode(mode === "sign-up" ? "sign-in" : "sign-up"); }}>{mode === "sign-up" ? "Already have an account? Sign in" : "New here? Create an account"}</button>}
        {mode === "reset" && <button className="text-btn" onClick={() => { setError(""); setNotice(""); setEmail(""); setMode("sign-in"); }}>Back to sign in</button>}
      </div>
      <p className="auth-foot">{mode === "sign-up" ? "Email and phone verification are required. Phone verification uses SMS and may incur charges." : "Sign-in uses your verified email and password."}</p>
    </AuthShell>
  );
}

function AuthShell({ children }: { children: ReactNode }) {
  return <main className="auth-shell"><section className="auth-card"><div className="brand auth-brand"><img className="logo-img" src="/logo-128.png" alt="" /><span>Command<b>JEE</b></span></div>{children}</section></main>;
}

function AuthMessage({ error, notice }: { error: string; notice?: string }) {
  if (!error && !notice) return null;
  return <p className={error ? "auth-message error" : "auth-message"} role={error ? "alert" : "status"}>{error || notice}</p>;
}
