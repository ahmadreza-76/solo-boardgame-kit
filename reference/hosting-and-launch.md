# From draft to live app: the two stages

Both reference apps went the same way, and the owner wants it again:
1. **Draft as a Claude artifact.** The whole game, playable, with no server: no login,
   no sync between devices, no bug reports, nothing that needs a database.
2. **Move to a server only when the person asks** ("move it to the server", "put it
   online"). Then add accounts, sync, bug reports and offline install, publish on
   Firebase, and walk the person through the steps only they can do.

Don't build server features in stage 1, and don't move to stage 2 without the ask.

## One codebase, two entry points
Build both stages from the same source from day one, so the move is an addition, not a
rewrite [Imperium example: `build.mjs`]:
- `src/ui/main.jsx` -> the artifact build (one self-contained HTML, or HTML + images).
  Saves use a local backend (browser storage, or the artifact's own storage if the host
  offers one).
- `src/ui/main-fb.jsx` -> the server build (`dist-offline/`: service worker, manifest,
  icons, Firebase backend). Added in stage 2.
- `saves.js` talks to a `backend` object (`useBackend(b)`), so swapping local storage
  for Firebase changes no game code. Keep `__APP_VERSION__` and other build-time flags in
  esbuild `define`.

## Stage 1: the draft artifact
- Everything else is real: full engine, opponent, every screen, both layouts, preview,
  drag and drop, themes, undo, every move saved on the device, save codes.
- Leave out (and hide in the UI): sign in, sync, Report a bug, install prompts.
- Artifact limits seen so far: outside network requests are blocked (Firebase can't be
  reached from an artifact), and there is a file-count limit per artifact and per
  publish call. If the images don't fit, pack them into sheets **at full resolution**;
  never shrink them. Read the artifact tool's own guide before publishing; limits change.
- Each round of feedback: rebuild, republish the artifact, say what changed.
- Save codes are how games move from the draft to the live app later.

## Stage 2: moving to the server (when the person asks)
### What Claude does
1. Ask which GitHub account should own the app repo; create it **private** (GitHub Pages
   was rejected because the free tier needs a public repo). Push the code.
2. Add the server build: `main-fb.jsx`, `firebase.js` backend, `Auth.jsx` (sign in /
   create account, "Log in to sync" on the title), local-first sync with sign-out wipe,
   service worker + manifest + icons (offline install), Report a bug, `firestore.rules`
   (owner-only saves + create-only bug reports), `deploy.yml`. Code in `shared-code/`;
   details in `saves-undo-sync.md` and `bug-reports.md`.
3. Test against the Firebase emulator (sync between two devices, sign up, sign out,
   bug report rules) before anything goes live.
4. Walk the person through their steps below, **one step at a time**, with the exact
   buttons to press, and wait for each to be done. Never ask them to paste a private key
   or password in the chat.
5. After the first deploy run passes: give the live address, ask them to create their
   account in the app, sign in on each device, and install it (Add to Home Screen on
   iPhone/iPad, Install app on a laptop browser). Then move their draft games over with
   save codes.
6. From then on: changes go to the repo, the person approves each deploy, and the draft
   artifact is left as it is (don't republish it unless they ask).

### What the person does (guide them; one-time)
1. **Create the Firebase project**: console.firebase.google.com > Add project. Name it
   after the game (e.g. `<game>-solo`; this becomes `<name>.web.app`). Google Analytics
   off. Stay on the free Spark plan.
2. **Register a web app**: Project overview > the `</>` (Web) button > a nickname >
   Register. Copy the `firebaseConfig` block and send it (it is not secret; it goes in
   `firebase.config.json`).
3. **Turn on sign-in**: Build > Authentication > Get started > Email/Password > Enable.
4. **Create the database**: Build > Firestore Database > Create database > production
   mode, a location near them (cannot be changed later).
5. **Turn on Hosting**: Build > Hosting > Get started, click through (no CLI needed;
   GitHub Actions deploys).
6. **Deploy key**: Project settings > Service accounts > Generate new private key (a JSON
   file downloads). In the Google Cloud console > IAM, give that service account the
   **Firebase Rules Admin** role as well (deploying the Firestore rules needs it; the
   Firebase CLI route also wanted Service Usage access, so the workflow uses the Rules
   REST API instead).
7. **Add the key to GitHub**: the app repo > Settings > Secrets and variables > Actions >
   New repository secret, name `FIREBASE_SERVICE_ACCOUNT`, paste the whole JSON. Then
   they can delete the downloaded file.
8. **Bug report reader** (if they want the daily check): a second service account with
   only the **Cloud Datastore Viewer** role (one per game project, or one account added to
   each project), its key added as a secret environment variable of the Claude cloud
   environment (e.g. `BUG_REPORT_READER_KEY`), never pasted in chat.
9. Approve the first deploy.

### The deploy workflow (`deploy.yml`)
On push to `main`: `npm ci`, `node build.mjs`, `FirebaseExtended/action-hosting-deploy`
with the `FIREBASE_SERVICE_ACCOUNT` secret and the project id, then publish
`firestore.rules` through `firebaserules.googleapis.com` (create a ruleset, patch the
`cloud.firestore` release), then set Hosting `maxVersions: 5` (full-size images are big).
A copy is in `imperium-code/deploy.yml`; add the rules step from this description.

### Things that went wrong before
- `firebase deploy --only firestore:rules` from Actions failed for lack of Service Usage
  access: use the Rules REST API.
- Firestore rejects `undefined` values and arrays inside arrays: sync silently stops.
- The "saving for offline" toast covered title buttons on phones until caching ended.
- Pushing to `main` deploys; always ask "Deploy it / Not yet" first.
