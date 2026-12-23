# Study logger + start reminder

Copy the `apps/web/src/...` files over your project (same paths).

Modified: lib/store.ts, lib/date.ts, lib/stats.ts, components/ui.tsx, components/Pomodoro.tsx,
components/EventWizard.tsx, components/CommandApp.tsx, components/pages/Dashboard.tsx, app/layout.tsx
New: components/StartReminder.tsx, app/logger.css (imported in layout.tsx; globals.css is untouched)

Also changed: onFocusComplete in CommandApp no longer writes `taskId: undefined` (Firestore rejects undefined).
Not run or type-checked - run `npm run typecheck:web` after copying.

# Round 2: retained pictures/history + diagnostics consent

New: components/ConsentGate.tsx, components/DiagnosticsRecorder.tsx
Modified: CommandApp.tsx (consent gate), ProfilePhotoEditor.tsx (never deletes from Storage; always writes history),
pages/Profile.tsx (history always on, toggles removed), app/logger.css (consent styles)
Root: firestore.rules, storage.rules, functions/src/index.ts (admin delete now also clears Storage)

Deploy: `firebase deploy --only firestore:rules,storage,functions:deleteUserAccount`
lib/profilePhotoHistory.ts is now unused and can be deleted.

# Round 3: edit, free/task Pomodoro, planned vs actual
New: components/PomodoroFlow.tsx, components/PaceCard.tsx
Rewritten: Pomodoro.tsx, TaskRow.tsx, Island.tsx, lib/stats.ts, pages/{Calendar,Planner,Today}.tsx
Patched: lib/store.ts (replaceTask, completeTask, updateFocus, FocusEntry.title/startedAt), lib/date.ts (minutesToFocus, fmtLong),
EventWizard.tsx (edit + prefill modes, "Continue to Log"), CommandApp.tsx, ui.tsx (Modal hideClose), StartReminder.tsx,
pages/Dashboard.tsx, pages/Profile.tsx, app/logger.css
