# CommandJEE

A JEE preparation workspace built as a Next.js web app with a shared chapter catalogue.

## Run locally

Requires Node.js 20+.

```powershell
npm install
npm run dev:web
```

Open http://localhost:3000.

## Firebase setup

The web app uses Firebase Authentication and Cloud Firestore. Copy `apps/web/.env.example` to `apps/web/.env.local` if the local file is not already present, then set the Firebase web configuration values. The Firebase web API key is a public client identifier; restrict it to the app's domains in Google Cloud.

In Firebase Console:

1. Enable Email/Password authentication. Email verification is required before the app unlocks.
2. Enable Google only if users want to link it to an existing email/password account.
3. In Authentication → Sign-in method (or Providers), enable the Phone provider. New and existing accounts must verify a phone number using an SMS code and a reCAPTCHA check. Add the app's domains under Authentication → Settings → Authorized domains. Firebase or the mobile carrier may charge for SMS; configure quotas and billing alerts before enabling this for real users.
4. Create the Firestore database and deploy the repository's `firestore.rules`.
5. Enable Firebase Storage and deploy the repository's `storage.rules` if users should upload profile pictures. The cropped preview is stored with the workspace, and the original image is kept privately in Storage. Without Storage, profile picture uploads will not work. Storage usage and downloads can incur charges.
6. Add `localhost` and the eventual production domain to authorized domains.
7. Configure Firebase App Check before opening the app to public traffic.

Each user has a separate workspace under their Firebase UID. Existing browser `localStorage` data is intentionally not imported.

## Account and free-tier limits

- Google can be linked after signing in with email/password.
- Account creation requires matching passwords and a phone number; choose a country code from the searchable picker and the number is formatted automatically. The primary email and phone must both be verified before the workspace unlocks.
- In local development (`next dev`), phone verification is a CAPTCHA-gated demo flow: no SMS is sent, and the fixed OTP is `010101`. Production builds continue to use Firebase Phone Auth.
- Optional secondary email and phone fields are contact details only; they are not verified or used to sign in.
- Firebase displays sign-in and phone-verification errors in plain language. Phone verification uses reCAPTCHA and Firebase SMS; charges/quotas depend on the Firebase project and destination country.
- Export requests require reauthentication and a typed phrase, wait 24 hours, and are limited to one every 30 days.
- Export and deletion requests require the account email, password, and a typed phrase. Logging in during the 30-day recovery period automatically cancels a deletion request.
- To keep the project free-tier-only, there is no scheduled Cloud Function. A deletion past its recovery window is physically cleaned up when that account next signs in; this is not background deletion if the user never returns.
- Hosting is intentionally undecided. The Firebase web-framework hosting integration may require a paid plan; evaluate free hosting separately before deployment.

Notifications, install/PWA support, passkeys/2FA, and Android are deferred.

## Interaction safety

Ask for explicit confirmation before applying any destructive change, including removing study blocks, mock tests, recurring classes or exceptions, and profile pictures. Undo feedback is useful but does not replace confirmation.

## Development admin tool

`admin/index.html` is a standalone admin page and can be copied elsewhere. It signs in through Firebase Authentication and calls the `deleteUserAccount` callable function; all administrator authorization is checked server-side using the Firebase Auth custom claim `admin: true`. Never put a service-account key or Admin SDK credential in the HTML file.

To grant administrator access, install the Functions dependencies, set `GOOGLE_APPLICATION_CREDENTIALS` to a trusted service-account JSON file kept outside this repository, then run:

```powershell
npm --prefix functions install
$env:GOOGLE_APPLICATION_CREDENTIALS = "C:\secure\service-account.json"
node functions\scripts\grantAdminClaim.cjs admin@example.com
```

Sign out and back in on the admin page to refresh the claim. Deploy the deletion endpoint with `firebase deploy --only functions:deleteUserAccount`. Cloud Functions deployment may require the Firebase project to use the Blaze plan. The admin tool permanently deletes the selected Firebase Authentication account and recursively removes all Firestore data under its user document; use only with trusted admins and development accounts.

## Included features

- Dashboard, Today, chapters, calendar, planner, revisions, mock tests, rule-based study manager, and Pomodoro
- Configurable study-day boundary (00:00 default, selectable in 30-minute steps through 08:00)
- Full 24-hour day timeline; blocks are split across logical days for daily totals
- Recurring class rules with per-occurrence cancellation and date/time changes
- Syllabus overview with subject status heatmaps and remaining-pace estimates
- Dark/light theme, profile, Firebase sync, and Firestore offline cache
