---
name: solo-boardgame-app
description: Build a personal solo web app for a physical board game (card extraction, rules engine, automated bot, themes, sync, undo, deploy), using the lessons from the Imperium solo app.
---

# Solo board game app

Use this when someone wants a playable, fully automated solo version of a
board game they own: they play their side on screen, the game's solo bot/automa plays
itself, and the app enforces the rules, scores, saves every move and syncs between
laptop, iPad and phone.

The reference build is the owner's Imperium solo app (its full source is in their private
Imperium repo; the private copy of this skill names it). This public repo is the kit:
this file, `NEXT-GAME-GUIDE.md`, `reference/ux-layout.md`, copies of the reusable Imperium
files in `reference/imperium-code/` and the TTS extraction scripts in
`reference/imperium-pipeline/`. Read the matching reference file before writing the same
piece for a new game; adapt it, don't start blank. When the private Imperium repo is
reachable, it is the source of truth where the copies differ.

## Ground rules (learned the hard way)

1. **Everything automated, manual tools as a safety net.** The person wants the app to
   run every card and bot step. Anything the engine can't do yet must still be playable
   through "Manual adjustments" (move card, add/remove resource, draw, etc.) with a
   confirmation, never a dead end.
2. **Rule precedence is the person's choice; ask it once and write it down.** For Imperium
   it was: official errata > newest expansion rulebook > base rulebook / solo rules >
   community setup guide (only for setup). Record the order in project memory and in a
   comment at the top of the setup/engine code.
3. **Never downscale card images**, not even for phones. Speed comes from caching,
   preloading and load order, never from lower resolution or heavier compression.
4. **Ask before deploying.** Build, test, screenshot, then post a decision card
   "Deploy X to the live app?" (Deploy it / Not yet). Push to `main` only after "Deploy".
   After the deploy run finishes, say it is live and to refresh once.
5. **Design choices go through mockups.** For any visible change, show 2-3 options as
   real screenshots on laptop AND phone (and iPad when layout differs), and let the
   person pick with a decision card. Phone layout changes need extra care: say plainly
   if a change touches phones.
6. **Card data is guilty until verified against the card images.** Every field that came
   from a scrape, tag list or OCR gets checked against the printed card.
7. **One person, private everything.** Private repo, Firestore rules owner-only,
   no personal data in URLs or requests to outside services.

## Phases

Work in this order. Keep a checklist; each phase ends with something the person can see.

### Phase 0: Intake
Ask for, or find in the project files:
- Rulebooks for base game + every expansion they own, solo rules / automa book, errata
  documents (rules errata AND card errata images), FAQ or BGG clarifications they trust.
- Card source: a Tabletop Simulator (TTS) mod JSON (best: has card images on sprite
  sheets + names/tags), or scans/photos, or a card database. Also player boards, bot
  cards/decision charts, tokens, box art and rulebook art (used for themes).
- Which content is in scope (boxes, factions/nations, variants, difficulty levels,
  campaign mode) and the rule precedence order.
- Devices they play on (laptop sizes, iPad orientation, phone).
Save the scope and precedence to project memory immediately.

### Phase 1: Card and component data
Pipeline (see `reference/imperium-pipeline/tools/`):
1. **Inventory** the TTS JSON (`inv.py`): walk `ObjectStates` recursively, including
   `ContainedObjects` (bags, decks) and `States` (flipped/alternate objects). Collect every
   `Card`/`CardCustom` with GUID, Nickname, Description, Tags, GMNotes, and its
   `CustomDeck` entry: `FaceURL`, `BackURL`, `NumWidth` x `NumHeight`, `UniqueBack`.
   `CardID` = deck key * 100 + index on the sheet. Also collect `Custom_Tile`,
   `Custom_Token`, `Custom_Model` and board images (player boards, bot boards, tokens,
   mats): their `ImageURL`/`ImageSecondaryURL` are the highest-quality component art you
   will get, and they feed the themes.
   Count cards per deck and compare with the rulebook's component list.

#### Extracting everything from the TTS file at the highest quality
- Download every unique sheet URL ONCE (Steam cloud / imgur / etc.), keep the originals
  untouched in a cache folder, record URL -> file in a map. Retry failures; some hosts
  rate-limit. Never work from TTS's own cached thumbnails.
- Check each sheet's real pixel size: cell = sheet width / NumWidth, sheet height /
  NumHeight. Some mods ship low-res sheets for some decks and high-res for others; if a
  deck is visibly soft, look for a better source (another mod version, publisher print
  files, the person's own scans) before accepting it, and tell the person.
- **Crop** each face (`crop.py`) at native resolution from the original sheet (with
  `Image.MAX_IMAGE_PIXELS = None`). With `UniqueBack`, the back sheet has the same grid;
  otherwise one back per deck. Keep landscape cards landscape. De-duplicate backs by a
  coarse perceptual hash so identical backs share one file.
- **Export** (`hiq.py`): one WebP per face/back, quality ~88, `method=6`, Lanczos only if
  the crop exceeds a generous cap (1100px portrait / 1600px landscape long side, i.e.
  bigger than any screen shows it). Never smaller. Name files by stable ids
  (`f_<cardid>`, `b_<hash>`, `l` prefix for landscape) so code and saves don't depend on
  sheet positions. Not sprite sheets: one file per card keeps every card sharp and lets
  the service worker cache them individually.
- Same quality on every device: no phone-sized variants. Make it fast with caching,
  preloading the market/hand first, and lazy loading off-screen galleries.
- **Errata images replace originals**: crop corrected cards from the errata PDF at high
  DPI (render at 300-600 DPI), save under the same file name, and list them in a
  protected list so rerunning the pipeline can't overwrite them (Imperium: 13 cards).
- Bot cards, player boards and reference cards get the same treatment; the bot's state
  card art is shown in the app beside its transcribed rows.
- Keep the pipeline scripts and the URL map in the repo (`tools/`) so it can be rerun,
  and keep extracted images in `assets/` (large; limit Hosting versions).

2. **Crop and export** every face, back and component as described above.
3. **Transcribe text**: OCR (`ocr.py`/`ocr2.py`, tesseract on upscaled, thresholded
   crops) as a first pass, then a careful read of each card image (by you, looking at the
   image) to produce clean text using a fixed token vocabulary like `{pop}`, `{goods}`,
   `{attack}`. Store as `cardtext.js` keyed by card id, front and back.
4. **Structured fields**: name, set/box, faction, type/suit, cost, VP, icons, player-count
   restrictions, keywords. Generate `cards.js` (`gen_data.py`) plus a hand-edited
   `overrides.json` for corrections that must survive regeneration.
5. **Audit against images**. Known traps from Imperium:
   - Tag data dropped repeated icons (a card with two Forest icons was tagged once) and
     misplaced some; 40 cards needed fixes from the images (kept in `iconFix.js`).
   - "In play" / "stays in play" markers were wrong on ~6 cards.
   - Player-count icons (3+/4+) were missing on 3 cards, so they leaked into solo.
   - A typo in a card name ("Propsperity") silently broke bot rule matching by name.
     Normalise names and test that every name the bot tables reference exists.
   - Errata'd cards: replace the image AND the text with the errata version; mark them so
     a pipeline rerun doesn't overwrite them.
   Make contact sheets (`sheets.py`) of all cards with the parsed fields overlaid, so
   the person (and you) can eyeball whole decks at once.
6. Write a test that fails if any card lacks text, image, type, or if any bot/rule
   reference points at a missing card name.

### Phase 2: Rules model
1. Read every rulebook page, solo section, errata and FAQ. Write a short structured rules
   summary (setup, round structure, turn options, end triggers, scoring, solo/bot rules,
   variants) with page references. Where sources disagree, apply the precedence order and
   note the decision with both page refs.
2. Turn setup into data + code (`setup.js`) and write `test/setup.mjs` that checks it
   against the book (deck sizes, starting hand, market, pile counts per variant).
3. List every edge case you found as a test idea.

### Phase 3: Engine
Architecture that worked (pure JS, no UI imports, runs in Node for tests):
- **State `G`** is one plain JSON object: zones as arrays of instance ids, `inst[uid]`
  for per-copy data (tokens, flips), `rng` seed for a deterministic shuffle, `log`, phase
  and turn fields, `opts` for variants. No classes, no Maps, no functions in state:
  it must `JSON.stringify` for saves, undo and sync.
- **Seeded RNG** stored in state, so a game replays identically and tests reproduce.
- **Flow module** (`flow.js`): round structure as small functions
  (player turn -> bot turn -> end-of-round effects -> next round / final round / scoring).
- **Card text DSL compiled to an effect tree** (`fxparse.js`): split the text into
  sections (play, exhaust/activated, passive, end-of-round, setup, cost), parse sentences
  into ops (`gain`, `pay`, `draw`, `acquire`, `choose`, `if`, `costTo`, `forEach`...).
  Anything the grammar can't parse becomes `{op:'manual'}` so it's visible, not silent.
  Cache compiled results by text.
- **Interpreter** (`fx.js`) runs the tree step by step and pauses on choices by pushing a
  prompt (`fxPrompts.js`); the UI answers, the interpreter resumes. Support Back and
  Cancel inside an effect.
- **Hand-written cards** (`fxCards.js`) for the few cards a grammar can't express, and
  **faction rules** (`nations.js`).
- **Named-card hooks** (`cardHooks.js`): one hook per moment ("on attack", "on acquire",
  "on reshuffle", "end of round"), each card registers what it does there. Keeps
  card-specific rules out of the core.
- **Scoring** (`score.js`) returns per-card lines (name, where, VP, why) so a finished
  game can be checked by hand, and keep those lines in the saved record.
- **Bot**: transcribe the bot's decision cards/charts into data rows
  `[trigger, displayText, dsl]` (`botTables.js`), e.g.
  `['trade','Play this {trade} and trigger it. Acquire a {civ}.','seq(trade(), acq(civ))']`.
  A tiny parser + evaluator (`bot.js`) runs them. Rules that mattered:
  - Rows are checked top to bottom; triggers can be an icon, a type, `Name:<card>`, or
    `a/b` alternatives; `other` is the fallback.
  - **Row resolution:** a row counts as resolved if ANY part of it happens
    (`seq` returns true if any step did). If nothing in the row could happen, roll the
    row back and try the NEXT matching row; if no row resolves, log "No effect could be
    resolved" and discard the card. Run each row, each `alt` branch and each
    `cost(pay, then)` inside a transaction (clone state, restore on failure).
  - **An attack that can't happen is NOT resolved**: steal/discard/recall/abandon/take
    unrest return false with a reason when the player has nothing to lose (no resource,
    empty hand, no region, empty unrest pile), so the fallback runs.
  - `alt(x, y)` = "do x; if unable, do y". Track and SHOW which branch ran and why
    ("if unable: has only 1 Goods"), because players will question the bot.
  - Tie-breaks (which market card, which slot) must follow the solo rulebook exactly;
    write them as one function and test them.
  - When the bot affects the human (attack, "you may draw"), pause and prompt the
    player, offering any passive defences their cards give.
  - The bot ignores things the rulebook says it ignores (e.g. Solstice); encode that.
- Log every step in plain language, with card names clickable in the UI.

### Phase 4: Tests (keep them all, run the relevant ones before every deploy)
- `sim.mjs`: plays full games automatically for every faction x bot x variant with a
  random legal player; asserts no exceptions, card conservation (every card is in exactly
  one zone), game ends, score computes. Thousands of seeds.
- `fx.mjs`: fuzz every card's effect from many random states; no crash, no undefined,
  no card duplication; `cards.mjs` holds per-card expected outcomes for tricky ones.
- `setup.mjs`: setup matches the books per variant.
- UI e2e with Playwright (`*.cjs`): new game, play cards by click and drag, bot turn,
  undo after reload, end game, campaign, every theme, phone/iPad/laptop viewports,
  offline install. Save screenshots; look at them.
- `fbsync.cjs` against the Firebase emulator: two devices, offline edits, conflicts,
  deletes, finished games.
- A full rules review pass at the end: walk the rulebook page by page against the code
  (this found several bot bugs in Imperium after everything "passed").

### Phase 5: UI/UX
Stack: Preact + esbuild, one `style.css`, no framework server. Screens: Home (continue
game, new game), New game (faction picker), Game, Games (ongoing / finished /
campaigns), Factions gallery, Settings.

Layout rules (see `reference/ux-layout.md` for detail):
- Breakpoints: **phone** = `(max-width:760px), (max-width:1023px) and (orientation:portrait)`
  (so an upright iPad uses the phone layout with bigger cards); **laptop/iPad landscape**
  above that; side column (bot + log) from ~1000px.
- Laptop: board in the middle, side column for bot state and log running full height,
  hand as a fan of FULL cards along the bottom with no panel behind it, hovered card laid
  out ~1.2x bigger (re-laid-out, not CSS-scaled, so it stays sharp), hand size in a badge.
- Phone: tabs Board / Bot / Log, sticky top bar (round, phase, menu), bottom action bar,
  hand in a dock; market also reachable from the Bot tab.
- Size cards with a CSS variable (`--cw`) per area and scale with the viewport.
- Drag a hand card onto the board to play it (pointer events, with a small movement
  threshold so a tap is still a tap). Card names in the log open the card.
- Player piles (deck, discard, history...) sit inside the player area, not in a far dock.

#### Card preview everywhere (hand, market, board, play area, log, bot cards, galleries)
One shared preview component (`CardZoom` in `Card.jsx`), fed by handlers that every card
gets. Exact behaviour from Imperium:
- **Mouse (laptop):** hover 280 ms -> full-size preview fixed at mid-height on the side of
  the screen away from the card (card on the left half -> preview on the right). Only
  after a REAL mouse movement in the last 500 ms (a resting trackpad/pencil pointer over
  a card that was redrawn under it must not open it). Closes on pointerleave, on any
  pointermove that isn't over a `.card`, on scroll, on pointerdown, when the tab is hidden.
- **Touch (phone/iPad):** long-press 420 ms -> preview centred on screen (up to 340px
  wide, 82vw, fits the height). Cancel if the finger moves > 10px (it's a scroll/drag).
  Closes when the finger lifts ANYWHERE (window-level pointerup/touchend listeners,
  because the card may re-render under the finger), plus 60 ms grace. Swallow the click
  the browser sends after a long-press (capture-phase click listener, ~900 ms window) so
  the preview doesn't also play/select the card.
- Preview size: `--cw:min(340px, 42vw, calc((100vh - 40px) * 340 / 480))`, landscape
  cards their own size; drawn from the same full-size image, so it is always sharp.
  Short fade-in, none with `prefers-reduced-motion`.
- Backs that are real card sides (power cards, state cards, bot cards) can be previewed too.

#### Stop the browser's own long-press image menu (phone bug seen in a later game)
On iOS/Android a long-press on an `<img>` opens "Save image / Download / Share" instead of
the app's preview. Prevent it on every card:
- Draw cards as a `<div>` with `background-image` (Imperium does this), or if you use
  `<img>`, give it `draggable="false"` and `pointer-events:none` inside a wrapper div that
  gets the handlers.
- CSS on `.card` (and card images): `-webkit-touch-callout:none; -webkit-user-select:none;
  user-select:none; -webkit-user-drag:none;`.
- `onContextMenu` on cards: `preventDefault()` on touch (Imperium does it while a touch
  preview is open; doing it always on card elements is fine).
- Test it in a Playwright touch context (`hasTouch:true, isMobile:true`): long-press a
  card in hand, market, board and log, and assert the app's preview shows.
- Per-turn counters (actions, exhaust tokens and the like) shown as tokens in the player
  banner: gold for actions, copper for exhaust tokens; a used one becomes an empty dashed
  circle; small −/+ to fix by hand. Also on phones (own row under the resources).
  Resources as icon + number.
- Laptop hand details: cards scale with the viewport (a `useViewport` hook), full cards
  always visible, no panel behind them, side column runs down behind the hand
  (`--side-h`), the bot-turn panel stays opaque. Hovered card is LAID OUT ~1.2x bigger
  from the full image (not `transform: scale`, which blurs). Hand size in a small badge
  with −/+.
- Optional fan tilt of hand cards, as a Settings toggle ("Fan the cards in your hand";
  tilted cards look slightly soft, so the person can switch it off).
- New game: a "You vs Bot" Versus banner with both factions' art, faction medallions with
  filters (box, complexity) and a Random button that picks within the filters, Guide
  buttons. A Factions gallery with art cards, filters, a page per faction (prev/next,
  rules text, key cards, strategy pages) and "Play as / Face the bot" buttons that preset
  New game.
- Every rule prompt is an answer bar with the choices, plus "Look at board" so the player
  can check the board before answering.
- Show the bot's turn step by step with highlights on the cards it touches; auto-advance
  with a speed setting and a step-through mode.
- Respect `env(safe-area-inset-*)`, `prefers-reduced-motion`, `hover:hover` for hover-only
  effects.

### Phase 6: Themes from the components
- Pull palette, textures and fonts from the box, card frames and rulebook art: sample
  colours from the card art, crop textures (stone, cloth, wood) from the components,
  choose display fonts that match the rulebook headings (bundle WOFF2 files for offline).
- Look like a game, not a website. Offer skins as mockups first; the Imperium set, which
  the person wants by default in every game: **Simple, Tabletop (default: wood + felt),
  Rulebook stone, Campaign night**, re-based on the new game's own art. Picked in
  Settings and the in-game Menu. Each is CSS variables under `:root[data-skin="..."]`. Set the skin in
  an inline script in `<head>` before the app loads, so there is no flash. Save per
  device. Default to the one the person picks.
- Use faction/box art for hero banners, faction medallions in the picker, and a
  "You vs Bot" versus banner on New game.

### Phase 7: Saves, undo, sync, offline, deploy
(Reference files: `saves.js`, `store.js`, `firebase.js`, `sw.js`, `build.mjs`,
`deploy.yml`, `firestore.rules`, `fbsync.cjs`.)
- **Every move saved** locally first (localStorage: an index of game metas + one key per
  game state). Games tab lists ongoing and finished games; several games/campaigns at
  once.
- **Undo**: every UI action goes through one `act(fn)` that pushes a JSON snapshot
  before mutating (cap ~80). Steps inside a multi-step prompt don't add undo points;
  ending a turn is a single undo point so Undo from the bot turn returns straight to
  clean-up. Keep the last ~10 undo steps per game on the device (not synced) keyed to a
  fingerprint of the state, so undo survives a reload.
- **Sync**: Firebase Auth (email/password) + Firestore, docs under
  `users/<uid>/games/m_<gid>` (meta) and `s_<gid>` (state as a JSON string). Local-first:
  push debounced (~1.2s) with retry; per game the newest `updatedAt` wins, different
  games are always kept; deletes are tombstones. If the open game changes on another
  device, load it and drop undo.
- **Firestore gotchas**: no `undefined` values and no arrays inside arrays (clean with
  an `fsSafe` pass, stringify inner arrays); keep the state as one JSON string; 1 MB doc
  limit, so keep state lean (trim the log). Breaking these silently stops sync, so run
  the emulator test after any change to the save layer.
- **Offline PWA**: manifest + service worker; cache every file by content hash, copy
  unchanged files from the old cache so updates only download what changed; show
  download progress; images included at full quality.
- **Hosting**: private GitHub repo, GitHub Actions builds on push to `main` and deploys
  to Firebase Hosting (Spark/free plan) with a `FIREBASE_SERVICE_ACCOUNT` secret; limit
  stored Hosting versions (`maxVersions`) because full-size images are big. Firestore
  rules: owner-only on `users/{uid}/**`. GitHub Pages needs a public repo on the free
  tier, so it was rejected.
- Save codes (export/import a game as text) as a fallback way to move games.

### Phase 8: Extras worth offering
Campaign mode if the rulebook has one: several campaigns and single games at once,
synced; the person picks the starting difficulty and it steps up one level after each
win; awards between games per the rulebook; abandoning a campaign ends its open game and
keeps the campaign in history as "Abandoned". Short game and
other official variants, a factions gallery with spotlight/strategy text and key cards,
practice mode, per-card score breakdown on finished games.

## Upgrading an existing game app to the Imperium standard
When a game app already exists, compare it with the Imperium source (the private Imperium repo)
and port every generic improvement that the game can use. First list what applies and
what doesn't, then build, test, and show laptop + phone screenshots, then ask
"Deploy it / Not yet". Checklist (fix bugs first, e.g. the native image long-press menu):
- Look & layout: 4 themes (Tabletop default) from the game's art; card preview on hover
  and long-press everywhere; laptop side column behind the hand; laptop hand of full
  cards with sharp 1.2x hover and hand badge; fan toggle; piles in the player area;
  gold/copper turn tokens in the banner; iPad landscape side column from 1000px; upright
  iPad + phones on the phone layout with a bigger hand; phone Board / Bot / Log tabs with
  the market on the Bot tab; drag to play; log card names open the card; Versus picker
  with filters and Random; faction gallery with per-faction pages.
- Cards & images: one full-size image per card, never downscaled; full-quality TTS
  extraction with errata images; audit names, suits, icons, VP, state icons, player-count
  cards against the images.
- Rules & bot: errata > expansion > base; compiled card-text engine with hand-written
  exceptions and per-card hooks; manual adjustments as backup; bot rows with the
  any-part-resolves / next-row / failed-attack rules; step box showing the branch and why;
  sims, fuzz, UI e2e and setup tests.
- Saves, sync, deploy: every move saved, undo, Games tab, save codes; local-first +
  Firebase email login + Firestore per-game sync (newest wins), owner-only rules, fsSafe,
  emulator test; offline PWA; private repo + Actions deploy to Firebase Hosting keeping 5
  versions; campaign mode if the rulebook has one (several at once, difficulty up after
  wins, abandoned campaigns stay in history).

## Working habits with the person
- Lead each reply with the result; attach screenshots (laptop + phone) for anything visual.
- Offer A/B(/C) options as decision cards with a recommendation; build the chosen one.
- Keep a rollback branch before big redesigns (Imperium kept `simple-ui`).
- Save each decision they make (rules, layout, deploy habits) to project memory the
  same turn.
- Before saying a rule is implemented, cite the rulebook page and show the test.
