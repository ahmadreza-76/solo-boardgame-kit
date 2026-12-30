# Shared code (snapshot 2026-12-17)

Current copies of the generic pieces of the two reference apps, newer than
`../imperium-code/` (2026-12-05). Adapt them; names of zones, resources and factions
are from the original games. The private app repos remain the source of truth.

| File | From | What it is |
|---|---|---|
| runner.js | Captain's Chair | generator effect runner: replay answers after reload/undo, cancel, step back, round-start mark, patches for manual changes, doom-deck warning |
| trigcheck.js | Captain's Chair | trigger checker: expected events from state differences vs raised events |
| audit-understand.test.js | Captain's Chair | dump printed text next to the parsed effect tree |
| audit-coverage.test.js | Captain's Chair | dead-step / never-true-condition coverage over random rich states |
| useless.test.js | Captain's Chair | options offered that change nothing |
| undo.test.js | Captain's Chair | undo at a new round returns to before End turn |
| saves.js | Imperium | local-first saves, per-game sync (newest wins), tombstones, fsSafe, sign-out flush + wipe, undo kept on device |
| firebase.js | Imperium | Firebase Auth + Firestore backend for saves.js |
| Auth.jsx | Imperium | sign in / create account form and title sheet |
| Load.jsx | Imperium | Load sheet: ongoing games and campaigns tabs, campaign sheet |
| Title.jsx | Imperium | title screen |
| Manual.jsx | Imperium | Manual adjustments window (game menu) |
| BugReport.jsx | Imperium (same file in both) | Report a bug sheet |
| firestore.rules | Imperium | owner-only saves + create-only bug reports with cooldown |
| motion.js | Imperium | FLIP card motion between zones |
| three/ | both | the 3D table, with its own README and a small demo |
| sound.js | Imperium | Web Audio sound effects, no files |
