# Study logger + start reminder

Copy the `apps/web/src/...` files over your project (same paths).

Modified: lib/store.ts, lib/date.ts, lib/stats.ts, components/ui.tsx, components/Pomodoro.tsx,
components/EventWizard.tsx, components/CommandApp.tsx, components/pages/Dashboard.tsx, app/layout.tsx
New: components/StartReminder.tsx, app/logger.css (imported in layout.tsx; globals.css is untouched)

Also changed: onFocusComplete in CommandApp no longer writes `taskId: undefined` (Firestore rejects undefined).
Not run or type-checked - run `npm run typecheck:web` after copying.
