---
name: solo-boardgame-app
description: Build a personal solo web app for any physical board game (component extraction, rules engine, automated opponent, themes, sync, undo, deploy), using the lessons from an Imperium solo app.
---

# Solo board game app

Use this when someone wants a playable, fully automated solo version of a board game they
own: they play their side on screen, the game's solo opponent (bot, automa, AI deck,
flowchart, dice table, scenario script) plays itself, or there is no opponent and they
chase a score or a scenario goal. The app enforces the rules, scores, saves every move and
syncs between laptop, iPad and phone.

This works for any kind of game: card-driven (deck-builders, tableau, engine builders),
board/map games (area control, hex maps, routes, dungeon crawls), tile laying, worker
placement, dice games, roll-and-write, scenario and campaign/legacy games.

**How to read this file.** Sections without a tag apply to every game. Sections tagged
**[Card-heavy]** come from Imperium, a card-driven deck-builder; use them when the game has
lots of cards with text, and skip or adapt them otherwise. **[Imperium example]** marks
concrete values from that build: treat them as a worked example, not as rules for the new
game. When something here doesn't fit the game, say so and design what the game needs.

The reference build is the owner's Imperium solo app (its full source is in their private
Imperium repo; the private copy of this skill names it). This public repo is the kit:
this file, `NEXT-GAME-GUIDE.md`, `reference/ux-layout.md`, copies of the reusable Imperium
files in `reference/imperium-code/` and the Tabletop Simulator (TTS) extraction scripts in
`reference/imperium-pipeline/`. Read the matching reference file before writing the same
piece for a new game; adapt it, don't start blank. When the private Imperium repo is
reachable, it is the source of truth where the copies differ.

## Ground rules (learned the hard way)

1. **Fully automated: the engine does everything, the player only decides.** Every rule,
   card/component effect, reaction, passive, cost, goal check, end-of-game score and
   opponent step runs in the engine. The player is prompted ONLY for a real decision
   (which card, which option, "you may"). Never ship a "do this by hand" step or an "is
   this condition true?" question as a design choice; the target is **zero manual
   steps**, enforced by tests (see Phase 3 "Automating every effect" and Phase 4).
   "Manual adjustments" (move a piece or card, add/remove a resource, change a track,
   draw, reroll...) stay only as a safety net for bugs, never a dead end, and they must
   not fire card reactions.
2. **Rule precedence is the person's choice; ask it once and write it down.** Usual order:
   official errata/FAQ > newest expansion rulebook > base rulebook / solo rules >
   trusted community guides (often only for setup). Record it in project memory and in a
   comment at the top of the setup/engine code.
3. **Never downscale component images**, not even for phones: cards, boards, tiles, maps,
   player mats. Speed comes from caching, preloading and load order, never from lower
   resolution or heavier compression.
4. **Ask before deploying.** Build, test, screenshot, then post a decision card
   "Deploy X to the live app?" (Deploy it / Not yet). Push to `main` only after "Deploy".
   After the deploy run finishes, say it is live and to refresh once.
5. **Design choices go through mockups.** For any visible change, show 2-3 options as
   real screenshots on laptop AND phone (and iPad when layout differs), and let the
   person pick with a decision card. Say plainly if a change touches the phone layout.
6. **Component data is guilty until verified against the images.** Every field that came
   from a scrape, tag list, OCR or your own reading gets checked against the printed
   component (card, tile, board space, track, die face).
7. **One person, private everything.** Private app repo, Firestore rules owner-only,
   no personal data in URLs or requests to outside services.

## Phase 0: Intake and game profile

Ask for, or find in the project files:
- Rulebooks for the base game + every expansion they own, the solo rules / automa book,
  scenario or campaign books, errata (rules errata AND corrected component images), FAQ
  or BGG clarifications they trust.
- Component sources: a TTS mod JSON (best), the publisher's print-and-play files, or
  scans/photos. Every component counts: cards, boards and maps, tiles, player mats,
  tracks, dice, tokens, miniatures/standees, bot cards and decision charts, score pads,
  box and rulebook art (for themes).
- Scope: which boxes, factions/characters/scenarios, variants, difficulty levels,
  campaign mode, and the rule precedence order.
- Devices they play on (laptop sizes, iPad orientation, phone).

Then write a **game profile** and save it to project memory. It decides which parts of
this skill apply:
- **Components:** which of cards / board or map / tiles / dice / tokens / player sheets /
  tracks / scenario book exist, and how many of each.
- **Opponent:** automa deck or bot cards, flowchart, priority list, dice-driven table,
  scripted scenario events, a "ghost" player, or none (beat your score / beat the game).
- **Space:** none, fixed slots (market, action spaces), a map graph (areas and borders),
  a grid (square or hex), tile placement with rotation.
- **Randomness:** shuffled decks, bags, dice, none. **Hidden information:** what the
  player may not see (deck order, face-down tiles, the bot's hand).
- **Turn structure:** rounds and phases, action points, simultaneous phases, interrupts
  and reactions, end-of-round upkeep.
- **End and scoring:** end triggers, final round rules, tie-breakers, how the bot scores.
- **Text-bearing components:** where rule text lives (cards, tiles, spaces, events,
  scenario pages). The more text, the more the effect DSL (Phase 3) pays off.

## Phase 1: Components and data

### 1a. Inventory every component (all games)
For each component type build a data file keyed by stable ids, plus one full-quality
image per face. What each type needs:
- **Cards [Card-heavy]:** name, set/box, type/suit, cost, VP, icons, keywords,
  player-count restrictions, text (front and back). See 1c.
- **Boards and maps:** model the board as data, not as a picture: a list of spaces/areas
  with id, name, type, printed bonuses and coordinates on the board image (measure
  centres/polygons on the full-size image once; store as % of width/height so it scales),
  plus adjacency (edges, borders, rivers, roads, one-way links). Grids: square
  `(col,row)` or hex axial `(q,r)` coordinates. Tracks (score, round, resources) as
  ordered lists of positions with their bonuses.
- **Tiles:** edges/connectors per side, rotation (0-3 or 0-5), terrain per segment,
  printed effects. Placement legality as a function of neighbours.
- **Dice:** faces per die (custom dice especially), how many, what each face means.
- **Tokens, pieces, cubes, workers:** the component LIMITS from the rulebook's component
  list (running out often matters), and where each can be.
- **Player sheets / roll-and-write sheets:** every box and how boxes unlock each other.
- **Scenario/campaign books:** per scenario setup, special rules, goals, events, story
  text references (long story text is the publisher's; keep it in the private app repo).

Count every component and compare with the rulebook's component list. Write a test that
fails on any missing image, missing field or dangling reference (a bot rule or effect
naming a component, space or card that doesn't exist).

### 1b. Extracting everything from the TTS file at the highest quality (all games)
Pipeline scripts: `reference/imperium-pipeline/tools/` (paths inside are from the original
machine; adjust them).
- **Inventory** the TTS JSON (`inv.py`): walk `ObjectStates` recursively, including
  `ContainedObjects` (bags, decks) and `States` (flipped/alternate objects). Collect:
  - `Card`/`CardCustom`/`Deck`/`DeckCustom` with GUID, Nickname, Description, Tags,
    GMNotes and their `CustomDeck` entry: `FaceURL`, `BackURL`, `NumWidth` x `NumHeight`,
    `UniqueBack` (`CardID` = deck key * 100 + index on the sheet).
  - `Custom_Board` (`CustomImage.ImageURL`), `Custom_Tile` and `Custom_Token`
    (`ImageURL` front, `ImageSecondaryURL` back; tile shape and thickness), `Custom_Dice`
    (`ImageURL` of the face sheet, `Type` = number of sides), `Custom_Model`
    (`MeshURL`, `DiffuseURL` texture), `Figurine_Custom` / standees (`ImageURL`), bags.
  - Snap points and object positions on boards: a free first draft of space coordinates
    and of the setup layout (verify against the rulebook).
  - Lua scripts (`LuaScript`): some mods encode setup, scoring or automa logic there.
    Useful as a cross-check, never as the rule source.
- Download every unique URL ONCE (Steam cloud / imgur / etc.), keep originals untouched
  in a cache folder, record URL -> file in a map. Retry failures; some hosts rate-limit.
  Never work from TTS's cached thumbnails.
- Check real pixel sizes. For card sheets, cell = sheet width / NumWidth, height /
  NumHeight. Some mods ship low-res sheets or boards for some parts; if something is
  visibly soft, look for a better source (another mod version, publisher print files, the
  person's scans) before accepting it, and tell the person.
- **Crop** each card face/back from its sheet at native resolution (`crop.py`, with
  `Image.MAX_IMAGE_PIXELS = None`). With `UniqueBack` the back sheet has the same grid;
  otherwise one back per deck. Boards, tiles and tokens are usually single images: keep
  them whole and at full size. Keep landscape components landscape. De-duplicate
  identical backs with a coarse perceptual hash.
- **Export** (`hiq.py`): one WebP per face, quality ~88, `method=6`, Lanczos only if the
  image exceeds a generous cap (cards: 1100px portrait / 1600px landscape long side;
  boards and maps: keep native, or tile very large maps into zoom levels rather than
  shrinking them). Never smaller. Stable file names (`f_<id>`, `b_<hash>`, `l` prefix for
  landscape) so code and saves don't depend on sheet positions. One file per component,
  not sprite sheets, so each stays sharp and the service worker caches it individually.
- **Errata images replace originals**: render corrected components from the errata PDF
  at 300-600 DPI, save under the same file name, and list them as protected so rerunning
  the pipeline can't overwrite them.
- Keep the scripts and the URL map in the app repo (`tools/`) so the pipeline can be
  rerun; keep extracted images in `assets/` (large: limit Hosting versions).

### 1c. Cards [Card-heavy]
1. **Transcribe text**: OCR (`ocr.py`/`ocr2.py`, tesseract on upscaled, thresholded
   crops) as a first pass, then a careful read of each card image (by you, looking at the
   image) into clean text with a fixed token vocabulary for icons (e.g. `{pop}`,
   `{goods}`, `{attack}`). Store as `cardtext.js` keyed by card id, front and back.
2. **Structured fields** generated into `cards.js` (`gen_data.py`), plus a hand-edited
   overrides file for corrections that must survive regeneration.
3. **Audit against images.** Traps found in Imperium [Imperium example]:
   - Tag data dropped repeated icons (two Forest icons tagged once) and misplaced some;
     40 cards needed fixes from the images.
   - "In play" / "stays in play" markers were wrong on ~6 cards.
   - Player-count icons (3+/4+) were missing on 3 cards, so they leaked into solo.
   - A typo in a card name ("Propsperity") silently broke bot rule matching by name.
     Normalise names and test that every name the bot tables reference exists.
   - Errata'd cards: replace the image AND the text.
4. **Contact sheets** (`sheets.py`): all cards with the parsed fields overlaid, so the
   person (and you) can eyeball whole decks at once.

### 1d. Boards, tiles, dice [non-card games]
- Draw the parsed board model back onto the full board image (space ids, adjacency lines,
  bonuses) and show it to the person: the board equivalent of contact sheets.
- For tiles, render every tile at every rotation with its parsed edges.
- For dice, list faces per die next to the face images.

## Phase 2: Rules model
1. Read every rulebook page, solo section, scenario page, errata and FAQ. Write a short
   structured rules summary (setup, round/phase structure, turn options, interrupts, end
   triggers, scoring, solo/opponent rules, variants) with page references. Where sources
   disagree, apply the precedence order and note the decision with both page refs.
2. Turn setup into data + code (`setup.js`) and write `test/setup.mjs` that checks it
   against the book per variant/scenario (component counts, starting positions, decks,
   markets, piles).
3. List every edge case as a test idea: component limits, empty decks/bags, ties,
   simultaneous triggers and their order, "if you can't" clauses.

## Phase 3: Engine
Architecture that worked (pure JS, no UI imports, runs in Node for tests):
- **State `G`** is one plain JSON object: zones/locations as arrays of instance ids,
  `inst[uid]` for per-piece data (tokens on it, rotation, flipped, damage), board
  occupancy by space id, tracks as numbers, `rng` seed, `log`, phase and turn fields,
  `opts` for variants/scenario. No classes, Maps or functions in state: it must
  `JSON.stringify` for saves, undo and sync.
- **Seeded RNG** stored in state for shuffles, bag draws and dice, so a game replays
  identically and tests reproduce. Because the seed is in state, undoing a die roll and
  rolling again gives the same result, so undo can't be used as a reroll button.
- **Flow module** (`flow.js`): the round/phase structure as small functions
  (player turn -> opponent turn -> upkeep -> next round / final round / scoring).
- **Legal actions**: one function `legalActions(G)` listing what the player may do now
  (play X, move piece Y to space Z, place a worker, place a tile at (q,r) with rotation
  r, reroll a die...) and one `apply(G, action)`. The UI highlights exactly these
  targets, and the simulator picks from them. For map games add helpers: adjacency,
  reachable spaces within N moves, paths, line of sight, area majority.
- **Effect DSL compiled to an effect tree** (`fxparse.js`), for any component with rule
  text (cards, tiles, spaces, events, scenario rules): split text into sections (when
  played, activated, passive, end of round, setup, cost), parse sentences into ops
  (`gain`, `pay`, `draw`, `move`, `place`, `roll`, `choose`, `if`, `costTo`,
  `forEach`...). Anything the grammar can't parse becomes `{op:'manual'}` so it's
  visible, not silent. For games with only a handful of distinct effects, hand-write
  them instead.
- **Interpreter** (`fx.js`) runs the tree step by step and pauses on choices by pushing a
  prompt (`fxPrompts.js`); the UI answers, the interpreter resumes. Back and Cancel work
  inside an effect.
- **Hand-written exceptions** (`fxCards.js`) for the few effects a grammar can't express,
  and **faction/character rules** (`nations.js`).
- **Named hooks** (`cardHooks.js`): one hook per moment ("on attack", "on acquire", "on
  move into space", "on reshuffle", "end of round"); each component registers what it
  does there. Keeps special cases out of the core.
- **Automating every effect: the layers.** One grammar never covers a whole card pool.
  Stack these layers so every line of rule text ends up automatic (details and a
  checklist in `reference/automation-layers.md`):
  1. **Grammar** (`fxparse.js`): the common phrasings -> ops. Cache by text.
  2. **Sentence overrides** (`fxCards.js`): a map from an exact sentence/clause (as
     printed, final period stripped) to a hand-written generator `(G, ctx, H)` or
     `{can, run}` when it is a cost that may be unpayable. Same for conditions
     ("If <cond>") and triggers ("After <trigger>"). The parser checks these maps first.
     A helper object `H` exposes the interpreter's primitives (pick, choose, run a
     sub-sentence, gain, move...) so overrides reuse the real rules.
  3. **Whole-text rewrites** for text the sentence splitter can't take apart (no comma
     after a trigger, several triggers in one text, names containing commas).
  4. **Typed data for static abilities**: passives/specials become data the engine reads
     where it applies (flags, extra slots by trait, hand-size functions, extra icons,
     cost substitutions, "considered a X"), not code that runs once.
  5. **A game-event bus**: low-level state changes (draw, discard, log, deploy, warp,
     dismiss, gain, spend, take/return, exhaust, control, shuffle/cycle, attacked) push
     events; a `flush()` after every op, play, opponent card and phase step fires
     reactions (with their once-per-refresh cost), triggered passives (no cost) and
     abilities usable from hand. Without this, "After X, ..." cards silently never fire.
     Self-triggers ("when this card is logged/dismissed") must look at the card where it
     went, with a snapshot of the tokens it had.
  6. **Replacement hooks** for "When ... would ..., instead" effects: called inside the
     action they replace (attack cancels, gain-instead, return-instead).
  7. **Opponent-forced effects** (`FORCE`): one function for "force your opponent to X"
     that applies the solo rules for the bot (hand effects do nothing, bot choices take
     the first legal option, "draw" = its rule, player chooses outcomes the bot can't make).
  8. **Hand-written checks** where the text is a goal or a cost with conditions: mission
     /objective goals (with the game's "same ship/location", wildcard and contributing-
     piece rules), development/enlist costs, end-game scoring.
  9. **Opponent grammar**: bot rows get the same treatment (atoms + hand-written prims);
     list leftovers with a test flag and add atoms until none remain.
  Track progress with a static tool that lists every op with a manual part, grouped by
  type, and work through the groups (play -> activations/attacks -> reactions ->
  passives -> specials -> costs -> opponent -> goals).
- **Scoring** (`score.js`) returns per-item lines (what, where, points, why) so a finished
  game can be checked by hand; keep those lines in the saved record.
- Log every step in plain language; names in the log open that component.

### The opponent (any solo system)
Transcribe the solo system into **data + a tiny evaluator**, whatever its form:
- **Automa/bot cards** [Imperium example: `botTables.js` + `bot.js`]: rows
  `[trigger, displayText, dsl]`, e.g.
  `['trade', 'Play this card and trigger it. Acquire a card.', 'seq(trade(), acq(civ))']`.
- **Flowcharts / priority lists**: an ordered list of `[condition, action]`; the first
  condition that holds and whose action can happen wins.
- **Dice or card-driven tables**: roll/draw -> row -> action list.
- **Scenario events/timelines**: triggers on round number or board state -> scripted steps.

Rules that apply to all of them:
- Check options top to bottom; the fallback (`other`, "otherwise") comes last.
- **Resolution:** a step/row counts as resolved if ANY part of it happens (`seq` returns
  true if any step did). If nothing could happen, roll it back and try the NEXT matching
  option; if none resolves, log why and continue as the rules say. Run each option, each
  `alt` branch and each `cost(pay, then)` inside a transaction (clone state, restore on
  failure).
- **An attack on the player that can't happen is NOT resolved** (nothing to steal, empty
  hand, no piece to remove, empty supply): return false with a reason so the fallback
  runs.
- `alt(x, y)` = "do x; if unable, do y". Track and SHOW which branch ran and why
  ("if unable: has only 1 Goods"), because players will question the bot.
- Tie-breaks (which target, which space, which card) follow the solo rulebook exactly;
  write them as one function per kind and test them. Map games usually need distance and
  direction tie-breaks: implement them literally.
- When the opponent affects the player, pause and prompt the player, offering any
  defences or reactions they have.
- Encode what the rulebook says the opponent ignores or does differently.
- No opponent (score attack / scenario): the "opponent" is the end condition and the
  score table; show progress toward the goal instead of a bot panel.

## Phase 4: Tests (keep them all, run the relevant ones before every deploy)
- `sim.mjs`: plays full games automatically for every faction/character x opponent x
  variant/scenario, picking random legal actions; asserts no exceptions, conservation
  (every component is in exactly one place, limits never exceeded), the game ends, the
  score computes. Thousands of seeds.
- `fx.mjs`: fuzz every effect from many random states; no crash, no `undefined`, no
  duplication; a per-component file holds expected outcomes for tricky ones. It counts
  manual prompts (and "is this true?" questions) and **fails if any appear**; the
  opponent test does the same for bot rows. Add a test that every end-game scoring line
  and every mission goal is computed, not left "check by hand".
- `setup.mjs`: setup matches the books per variant/scenario.
- Board/tile games: tests for adjacency, movement, placement legality and every
  opponent tie-break, built from the rulebook's examples.
- UI e2e with Playwright (`*.cjs`): new game, play by click and drag, opponent turn, undo
  after reload, end game, campaign, every theme, phone/iPad/laptop viewports, touch
  long-press preview, offline install. Save screenshots; look at them.
- `fbsync.cjs` against the Firebase emulator: two devices, offline edits, conflicts,
  deletes, finished games.
- A full rules review pass at the end: walk the rulebook page by page against the code
  (in Imperium this found several bot bugs after everything "passed").

## Phase 5: UI/UX
Stack: Preact + esbuild, one `style.css`, no framework server. Screens: Home (continue
game, new game), New game (faction/character/scenario picker), Game, Games (ongoing /
finished / campaigns), a gallery of factions/characters/scenarios, Settings.

### Layout for every game
- Breakpoints: **phone** = `(max-width:760px), (max-width:1023px) and (orientation:portrait)`
  (an upright iPad gets the phone layout with bigger components); **laptop/iPad
  landscape** above that; side column (opponent + log) from ~1000px.
- Laptop: the main play area in the middle, a side column for the opponent's state and
  the log running full height, the player's own area (resources, tracks, pieces, piles)
  near the bottom.
- Phone: tabs (Imperium: Board / Bot / Log), sticky top bar (round, phase, menu), bottom
  action bar. Shared areas the player needs while reasoning about the opponent (a market,
  the map) are also reachable from the opponent tab.
- Size components with CSS variables (`--cw` for card width, a board scale variable) per
  area, scaled with the viewport.
- Per-turn counters (actions, workers left, exhaust tokens, moves) as tokens in the
  player banner that empty out: gold for actions, copper for secondary tokens; used ones
  become dashed empty circles; small −/+ to fix by hand. Also on phones (own row under the
  resources). Resources as icon + number.
- Every rule prompt is an answer bar with the choices plus "Look at board", so the player
  can check the board before answering. Legal targets are highlighted.
- Show the opponent's turn step by step with highlights on what it touches; auto-advance
  with a speed setting and a step-through mode.
- New game: a "You vs Bot" Versus banner with both sides' art, medallions with filters
  (box, complexity...) and a Random button that picks within the filters. A gallery with
  a page per faction/character/scenario (prev/next, rules text, key components, strategy
  notes) and "Play as / Face the bot" buttons that preset New game.
- Respect `env(safe-area-inset-*)`, `prefers-reduced-motion`, and `hover:hover` for
  hover-only effects.

### Board and map games
- The board is the centre. If it fits legibly, show it whole; otherwise pan and zoom
  (pinch and two-finger drag on touch, wheel and drag with a mouse, a "fit" button),
  starting at fit-to-screen. Keep the full-size board image so zooming stays sharp.
- Draw pieces, tokens and markers as an overlay positioned by the space coordinates
  (Phase 1), not baked into the image. Tap/click a space for its details; drag a piece to
  a highlighted legal space to move it; tiles show a ghost with rotate buttons before
  placing.
- On phones, give the board most of the screen; the player area and log become tabs or a
  bottom sheet.

### Cards [Card-heavy]
- Laptop hand: full cards always visible along the bottom, scaled to the screen (a
  `useViewport` hook), no panel behind them, the side column runs down behind the hand
  (`--side-h`), the opponent-turn panel stays opaque. The hovered card is LAID OUT ~1.2x
  bigger from the full image (not `transform: scale`, which blurs). Hand size in a small
  badge with −/+.
- Optional fan tilt of hand cards as a Settings toggle (tilted cards look slightly soft).
- Phone: hand in a dock; the market on the Bot tab too.
- Drag a hand card onto the board to play it (pointer events with a small movement
  threshold so a tap is still a tap).
- Player piles (deck, discard, history...) sit inside the player area.

### Component preview everywhere (cards, tiles, spaces, bot cards, galleries, log)
One shared preview component (Imperium: `CardZoom` in `Card.jsx`), fed by handlers every
previewable thing gets. Exact behaviour [Imperium example, worked well]:
- **Mouse:** hover 280 ms -> full-size preview at mid-height on the side of the screen
  away from the item. Only after a REAL mouse movement in the last 500 ms (a resting
  trackpad/pencil pointer over something redrawn under it must not open it). Closes on
  pointerleave, on pointermove off the item, on scroll, on pointerdown, when hidden.
- **Touch:** long-press 420 ms -> preview centred (card: up to 340px wide, 82vw, fits the
  height). Cancel if the finger moves > 10px (scroll/drag). Closes when the finger lifts
  ANYWHERE (window-level pointerup/touchend; the item may re-render under the finger),
  plus 60 ms grace. Swallow the click the browser sends after a long-press (capture-phase
  click listener, ~900 ms) so the preview doesn't also act on the item.
- Drawn from the same full-size image, so always sharp. Short fade-in, none with
  `prefers-reduced-motion`. Backs that are real faces (power cards, bot cards) too.
- For map spaces, the "preview" is a details panel (name, bonuses, occupants).

### Stop the browser's own long-press image menu (phones)
On iOS/Android a long-press on an `<img>` opens "Save image / Download / Share" instead of
the app's preview. For every component image:
- Draw it as a `<div>` with `background-image` (Imperium does this), or give an `<img>`
  `draggable="false"` and `pointer-events:none` inside a wrapper that gets the handlers.
- CSS: `-webkit-touch-callout:none; -webkit-user-select:none; user-select:none;
  -webkit-user-drag:none;`.
- `onContextMenu` -> `preventDefault()` on touch.
- Test in a Playwright touch context (`hasTouch:true, isMobile:true`): long-press items in
  every area and assert the app's preview shows.

## Phase 6: Themes from the components
- Look like a game, not a website. Pull palette, textures and fonts from the box, board,
  cards and rulebook art: sample colours from the art, crop textures (wood, stone, cloth,
  parchment, the board's own terrain) from the components, pick display fonts that match
  the rulebook headings (bundle WOFF2 files for offline).
- Offer skins as mockups first. The set the owner wants by default in every game:
  **Simple, Tabletop (default: wood + felt), Rulebook stone, Campaign night**, each
  re-based on the new game's own art. Picked in Settings and the in-game Menu. Each is CSS
  variables under `:root[data-skin="..."]`; set the skin in an inline `<head>` script
  before the app loads (no flash). Saved per device.
- Use faction/character/box art for hero banners, medallions in the picker and the Versus
  banner.

## Phase 7: Saves, undo, sync, offline, deploy (all games)
(Reference files: `saves.js`, `store.js`, `firebase.js`, `sw.js`, `build.mjs`,
`deploy.yml`, `firestore.rules`, `fbsync.cjs`.)
- **Every move saved** locally first (localStorage: an index of game metas + one key per
  game state). Games tab lists ongoing and finished games; several games/campaigns at
  once.
- **Undo**: every UI action goes through one `act(fn)` that pushes a JSON snapshot
  before mutating (cap ~80). Steps inside a multi-step prompt don't add undo points;
  ending a turn is a single undo point so Undo from the opponent's turn returns straight
  to the end of the player's turn. Keep the last ~10 undo steps per game on the device
  (not synced), keyed to a fingerprint of the state, so undo survives a reload.
- **Sync**: Firebase Auth (email/password) + Firestore, docs under
  `users/<uid>/games/m_<gid>` (meta) and `s_<gid>` (state as a JSON string). Local-first:
  push debounced (~1.2 s) with retry; per game the newest `updatedAt` wins; different
  games are always kept; deletes are tombstones. If the open game changes on another
  device, load it and drop undo.
- **Firestore gotchas**: no `undefined` values and no arrays inside arrays (clean with an
  `fsSafe` pass, stringify inner arrays; grids and boards are often nested arrays!), keep
  the state as one JSON string, 1 MB doc limit (keep state lean, trim the log). Breaking
  these silently stops sync, so run the emulator test after any change to the save layer.
- **Offline PWA**: manifest + service worker; cache every file by content hash, copy
  unchanged files from the old cache so updates download only what changed; show download
  progress; images at full quality.
- **Hosting**: private GitHub repo; GitHub Actions builds on push to `main` and deploys to
  Firebase Hosting (Spark/free plan) with a `FIREBASE_SERVICE_ACCOUNT` secret; keep only
  the last 5 Hosting versions (`maxVersions`) because full-size images are big. Firestore
  rules owner-only on `users/{uid}/**`. (GitHub Pages needs a public repo on the free
  tier, so it was rejected.)
- Save codes (export/import a game as text) as a fallback way to move games.

## Phase 8: Extras worth offering (if the game has them)
- Campaign mode: several campaigns and single games at once, synced; the person picks the
  starting difficulty and it steps up after each win (or follow the campaign book);
  rewards/persistent changes between games per the rulebook; abandoning a campaign ends
  its open game and keeps the campaign in history as "Abandoned".
- Legacy/persistent state: store it per campaign, never inside a single game's state.
- Short game and other official variants, difficulty levels, practice mode, a gallery
  with strategy notes and key components, a per-item score breakdown on finished games.

## Upgrading an existing game app to this standard
When a game app already exists, compare it with the Imperium source (the private Imperium
repo) and port every generic improvement the game can use. First list what applies and
what doesn't (and why), then build, test, show laptop + phone screenshots, then ask
"Deploy it / Not yet". Fix bugs first (e.g. the native image long-press menu). Checklist,
each item "if applicable":
- Look & layout: 4 themes (Tabletop default) from the game's art; component preview on
  hover and long-press everywhere; laptop side column; iPad landscape side column from
  1000px; upright iPad + phones on the phone layout; phone tabs with shared areas on the
  opponent tab; turn tokens in the banner; names in the log open the component; Versus
  picker with filters and Random; gallery with per-item pages. Card games also: full-card
  laptop hand with sharp 1.2x hover and badge, fan toggle, piles in the player area, drag
  to play. Board games also: pan/zoom board, overlay pieces, highlighted legal spaces.
- Components & images: one full-size image per component, never downscaled; full-quality
  TTS extraction with errata images; audit all data against the images.
- Rules & opponent: rule precedence; legal-action generator; effect engine with
  hand-written exceptions and hooks; manual adjustments as backup; opponent as data with
  the any-part-resolves / next-option / failed-attack rules; step box showing the branch
  and why; sims, fuzz, UI e2e and setup tests.
- Saves, sync, deploy: every move saved, undo, Games tab, save codes; local-first +
  Firebase email login + Firestore per-game sync (newest wins), owner-only rules, fsSafe,
  emulator test; offline PWA; private repo + Actions deploy keeping 5 versions; campaign
  mode if the rulebook has one.

## Working habits with the person
- Lead each reply with the result; attach screenshots (laptop + phone) for anything visual.
- Offer A/B(/C) options as decision cards with a recommendation; build the chosen one.
- Keep a rollback branch before big redesigns.
- Save each decision they make (rules, layout, deploy habits) to project memory the
  same turn.
- Before saying a rule is implemented, cite the rulebook page and show the test.
- When something new applies to every game, propose updating this kit repo.

## Updating this kit (read before changing the skill)
The skill saved in the owner's Claude account is only a loader: it fetches this file from
`main` every time it runs. So every improvement goes into THIS repo (`SKILL.md`,
`NEXT-GAME-GUIDE.md`, `reference/*`) as a commit to `main`, with the person's OK. Never
propose an edit to the saved skill to add guidance; the loader doesn't need to change.
Keep the repo public-safe: no component images, card/rulebook/bot text, keys, emails,
personal names or private repo names.
