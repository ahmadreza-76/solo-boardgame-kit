# Saves, undo, accounts and sync

Reference code: `shared-code/saves.js` (local-first saves + sync + sign-out), `firebase.js`
(the Firebase backend), `Auth.jsx` (sign in / create account), `Load.jsx` (Load sheet),
`runner.js` (step back / cancel inside an effect), `undo.test.js`, and the older
`imperium-code/` copies (store.js `act`, fbsync.cjs emulator test).

## Saves
- Every move is saved locally first: an index of game metas + one key per game state.
- Several games and campaigns at once. Each meta: id, mode, sides, round, status,
  `updatedAt`, score lines once finished, campaign id if any.
- **Save codes**: export/import one or more games as text (Settings, and "Copy save code"
  in the game menu, with a text box when the clipboard is blocked). The bug report
  attaches one.

## Undo
- Every UI action goes through one `act(fn)` that pushes a JSON snapshot before mutating
  (cap ~80). Steps inside a multi-step prompt don't add undo points; inside a prompt
  there is **Step back** (drop the last answer, replay) and **Cancel** (restore the
  snapshot), see engine-patterns.md section 1.
- Ending the turn is one undo point. **Undo or Step back at the start of a new round
  goes back to before End turn, never into the opponent's turn** (the whole clean-up +
  opponent turn is called off). Mark the round start inside the end-turn effect to know
  where that line is.
- No opponent-turn summary pops up after an undo; it only shows when the opponent's turn
  really ended.
- Seeded RNG in state: undo + redo gives the same shuffle/roll, so undo is no reroll.
- Keep the last ~10 undo steps per game on the device (not synced), keyed to a state
  fingerprint, so undo survives a reload. If the open game changes on another device,
  load it and drop undo.

## Accounts
- Firebase Auth email + password. **Sign in** and **Create account** in Settings, and a
  "Log in to sync between devices" button on the title screen while signed out.
- **Only the signed-in account's games live on the device.** Sign out first uploads
  what is waiting, then wipes local games; offline with unsent games, warn before
  signing out. Games played while signed out merge into the next account that signs in
  (newest copy wins). No per-account copies on one device.
- Test the sign-up and sign-out flows against the Firebase emulator.

## Sync
- Firestore docs under `users/<uid>/games/m_<gid>` (meta) and `s_<gid>` (state as one
  JSON string). Push debounced (~1.2 s) with retry; per game the newest `updatedAt`
  wins; different games are always kept; deletes are tombstones.
- **Firestore gotchas**: no `undefined` values, no arrays inside arrays (an `fsSafe`
  pass; boards and grids are often nested arrays), 1 MB doc limit (keep the log trimmed),
  state as a JSON string. Breaking these silently stops sync: run the emulator test after
  any change to the save layer.
- Rules: `users/{uid}/**` readable and writable only by that uid.
- Firestore rules deploy: `firebase deploy` from Actions needed Service Usage access the
  deploy account lacked; deploying the rules through the Firebase Rules REST API with a
  "Firebase Rules Admin" service account worked. Put that step in `deploy.yml`.

## Offline
Manifest + service worker; cache every file by content hash, copy unchanged files from
the old cache so an update downloads only what changed; show download progress ("saving
for offline" toast; keep it from covering buttons on phones); full-quality images.

## Hosting
Private GitHub repo; Actions builds on push to `main` and deploys to Firebase Hosting
(free plan) with a `FIREBASE_SERVICE_ACCOUNT` secret; keep the last 5 Hosting versions
(full-size images are big). GitHub Pages needs a public repo on the free tier.
