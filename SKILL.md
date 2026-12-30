---
name: solo-boardgame-app
description: Guided builder for a personal, fully automated solo web app of any physical board game. Interviews the owner (game, TTS file, rulebooks, modes), then designs, builds, audits and deploys it, asking only real decisions.
---

# Solo board game app: guided builder

Use this when someone wants a playable, fully automated solo version of a board game they
own: they play their side on screen, the game's solo opponent (bot, automa, AI deck,
flowchart, dice table, scenario script) plays itself, or there is no opponent and they
chase a score or a scenario goal. The app enforces every rule, resolves every component
effect and reaction, scores, saves every move, has undo, accounts and sync between
laptop, iPad and phone, works offline, and has a title screen, the game's modes (and campaign, if it has one),
themes made from the game's art, and in-app bug reports. It is playable on laptop and
phone, each with its own layout, and the owner chooses whether the table is 2D, 3D (on a
computer) or both.

It works for any kind of game: card-driven (deck-builders, tableau, engine builders),
board/map games, tile laying, worker placement, dice games, roll-and-write, scenario and
campaign/legacy games.

Everything here was learned building two complete solo apps: **Imperium** (a card-driven
deck-builder against a bot deck with state cards) and **Captain's Chair** (cards +
locations against a bot deck resolved through command cards). Sections without a tag
apply to every game. **[Card-heavy]** parts apply when the game has many cards with
text. **[Imperium example]** / **[Captain's Chair example]** mark concrete values from
those builds: worked examples, not rules for the new game. When something doesn't fit
the game, say so and design what the game needs.

## The owner's three main rules (they win over everything else in this kit)
1. **Missing something or unsure? Ask the person. Never search the web for it.** This holds
   for any missing information and any question, at every stage: rules, card text, rulings,
   art, sizes, what they would like. Don't fill the gap from memory either. (The only web
   reading allowed is the official documentation of the technical tools, such as Firebase.)
2. **Everything as automatic, beautiful and game-like as possible.** Every card effect,
   action, cost, trigger, opponent step and score happens by itself, and two things always
   come with that:
   - **The player sees what happened.** Nothing changes silently: things move and light up
     where the change is, the opponent's turn can be followed step by step, and the log says
     what changed and which card or rule caused it. An effect that did nothing says why.
   - **The player gets every choice that is theirs:** which card, which option, "you may",
     and the order of effects when the order matters. When it can't matter, don't ask.
3. **Designs and themes come from the game itself:** its colours and its art, as found in the
   box, the rulebook, the cards, the boards and the pieces. This goes for every theme, menu,
   icon, logo, animation and the room around a 3D table. Never a generic look.

Check every milestone against these three before showing it.

## Always ask first: 2D, 3D or both?
Every time the person wants to create a new board game app, ask whether they want **2D, 3D
or both** before anything is designed or built (one decision card in intake Round 1; recommend
both). Don't assume an answer from earlier games, and skip the question only when they already
said it for this game. Save the answer in the game profile. What each choice means, and
everything about building the 3D table, is in `reference/3d-table.md`.

## Nothing here is assumed: the new game decides
Everything in this kit was learned from two games that both had cards, a bot opponent and
a campaign. **The new game may have none of these.** Its solo mode may have no bot at
all (beat your own score, beat the game, a scenario timer, a "ghost" player), it may
have no campaign, or be campaign-only, it may have no cards at all (a map, tiles, dice,
a roll-and-write sheet, worker placement), it may be cooperative-played-solo with
several hands, or have something neither reference game had. So:
- Treat every section, pattern, screen and checklist item here as **a candidate, not a
  requirement**. Use it only when the game profile (Phase 0) shows the game has that
  thing.
- Before each milestone, decide per item: **applies / adapt / doesn't apply**, and say
  why in the build status (e.g. "no opponent: no opponent turn, undo rule, summary or
  bot panel; show progress toward the score goal instead").
- Rename everything in the game's own words (the opponent, the campaign, the market,
  the resources).
- Design what the game needs even when the kit says nothing about it (a hex map, a
  timeline, simultaneous action selection, a dice pool...), using the same principles:
  fully automated, only real decisions, sharp images, laptop and phone layouts, undo,
  saves, sync, tests against the rulebook.
- Never ask the person about a feature the game doesn't have (no "include the campaign?"
  for a game without one), and never bend the game to fit this kit.

## The kit files (read them when you reach that part)
This file is the entry point. The rest of the kit is in the public repo
`ahmadreza-76/solo-boardgame-kit` (branch `main`); fetch a file with
`https://raw.githubusercontent.com/ahmadreza-76/solo-boardgame-kit/main/<path>` or clone the repo.

| When | Read |
|---|---|
| Starting a new game | `reference/intake.md` (the interview), `reference/build-checklist.md` (the plan) |
| Engine and effects | `reference/engine-patterns.md`, `reference/automation-layers.md` |
| Testing against component text and rulebooks | `reference/audits.md` |
| Title, menus, Load, History, game menu, manual adjustments | `reference/app-shell.md` |
| Draft artifact first, then moving to Firebase and guiding the person's setup | `reference/hosting-and-launch.md` |
| Saves, undo, accounts, sync, offline, hosting | `reference/saves-undo-sync.md` |
| In-app bug reports and the daily check | `reference/bug-reports.md` |
| Themes, logo/icon, layout, motion, sound | `reference/look-and-feel.md`, `reference/ux-layout.md` |
| 3D table (when the person chose 3D or both) | `reference/3d-table.md`, `reference/shared-code/three/` |
| Modes, difficulties, campaigns | `reference/modes-campaigns.md` |
| Code to adapt | `reference/shared-code/` (newest), `reference/imperium-code/`, `reference/imperium-pipeline/` (TTS extraction) |

Read the matching file before writing that piece; adapt the reference code, don't start
blank.

## How this skill runs
1. **Intake interview** (`reference/intake.md`): ask, in a few rounds, for the game's
   name and boxes, **2D, 3D or both**, the TTS file, the rulebooks and every other resource, then how they
   want to play (rule order, modes, devices, sync, bug reports, look, logo), then
   **"anything else I should know?"** before you start studying. Save every answer to
   project memory.
2. **Study everything** on your own: extract every component (Phase 1), read every
   rulebook page (Phase 2), write the game profile and the rules notes.
3. **One round of questions**: the game profile to confirm, the modes found, and every
   real ambiguity as a decision card with your recommendation. End it by asking
   **"anything else I should know?"** once more, then start building.
4. **Build without stopping**, milestone by milestone (`reference/build-checklist.md`),
   keeping a visible progress checklist. Each milestone ends with a short result and,
   where the checklist says Ask, a decision (play the first version, pick a look,
   rulings from an audit batch, Deploy).
   The build is published as a **draft Claude artifact** first: the whole game, but no
   login, sync, bug reports or anything else that needs a database
   (`reference/hosting-and-launch.md`).
5. **Audit** against the component text and the rulebooks in batches
   (`reference/audits.md`) and report each batch.
6. **Move to the server only when the person asks**: add accounts, sync, bug reports
   and offline install, set up the private repo and Firebase, and guide the person
   through their one-time steps one at a time. Then keep improving from their feedback
   and the in-app bug reports, with a Deploy question before each release.

### Decide or ask?
Decide yourself (and say what you chose) when the rulebook, errata, FAQ or an earlier
ruling answers it, or when it is a technical choice. Ask (decision card with a
recommended option) when:
- two sources disagree and the precedence order doesn't settle it, or the books don't
  cover a case;
- a component effect can honestly be read two ways (show the component picture);
- whether to include a mode, module, variant, challenge or expansion;
- a visible design direction (mockups), anything touching a layout they already approved;
- a step that can't be undone: deploying, deleting saved data, account or billing steps.
While waiting, keep building on the recommended option and log the question in the app
repo's `docs/open-questions.md`. Batch small questions onto one page instead of many
interruptions. Never ask what memory, the files or an earlier answer already settle.

## Ground rules (learned the hard way)
0. **Only the person's materials; no web search for the game.** Everything about the
   game (rules, rulings, FAQ, errata, component data, setup, modes, art) comes only from
   what the person sends: the TTS file, the rulebooks and the other files they upload,
   and their answers. Don't search the web, forums or rules sites for the game, and
   don't fill gaps from memory. When something is missing, unclear or contradictory,
   **ask the person** (batched, with your recommendation, see "Decide or ask?"), or ask
   them to send the missing file. Keep everything they send in the project files and the
   private app repo; refer back to it instead of asking again. (Downloading the image
   URLs listed inside their TTS file is part of extracting their materials, not a web
   search. Technical docs for tools and hosting are fine to look up.)
1. **Fully automated: the engine does everything, the player only decides.** Every rule,
   component effect, reaction, passive, cost, goal check, end-of-game score and
   opponent step runs in the engine. The player is prompted ONLY for a real decision
   (which card, which option, "you may", in which order). Never ship a "do this by hand"
   step or an "is this condition true?" question; the target is **zero manual steps**,
   enforced by tests. "Manual adjustments" exist only as a safety net in the game menu,
   never as a dead end, and they don't fire reactions.
2. **Rule precedence is the person's choice; ask it once and write it down** (project
   memory + top of `docs/rules-notes.md`). Usual order: errata/FAQ > newest expansion
   rulebook > base rulebook / solo rules > guides the person sent.
3. **Never downscale component images**, not even for phones. Speed comes from caching,
   preloading and load order, never from lower resolution or heavier compression.
4. **Ask before deploying.** Build, test, look at screenshots, then ask "Deploy it / Not
   yet". Push to the live branch only after "Deploy". Say when it is live.
5. **Design choices go through mockups** (laptop AND phone, iPad when it differs). Say
   plainly when a change touches the phone layout.
6. **Component data is guilty until verified against the images.**
7. **Every ruling becomes a test** and a line in `docs/rules-notes.md` with its source.
8. **Laptop and phone are both first-class.** The game must be fully playable on a
   laptop and on a phone (upright and sideways), and on an iPad. They need different
   layouts (phone: tabs and a dock; laptop: side column and a full hand or board); design
   and test both for every screen, never shrink the laptop layout onto a phone. The 3D
   table is for computers only: with 3D, phones keep the 2D layout (unless the person
   chose only 3D, knowing that means no phone version).
9. **Preview and drag-and-drop must work with mouse AND touch.** Every component can be
   previewed (hover with a mouse, long-press on touch) and every component the player
   moves (cards to play, pieces, tiles, workers, dice) can be dragged to a legal target
   with a mouse or a finger, with tap/click as the alternative. Browser tests cover both
   on laptop, phone and sideways phone (see Phase 5).
10. **One person, private everything.** Private app repo, owner-only Firestore rules, no
   personal data in URLs or requests to outside services. This kit repo is public: no
   component images, component/rulebook/bot text, keys, emails or personal names here.

## Phase 0: Game profile
After the intake rounds and a first read of the materials, write a **game profile**, save
it to project memory, and ask the person to correct it. It decides which parts of this
skill apply:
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
- **End and scoring:** end triggers (including sudden losses), final round rules,
  tie-breakers (in solo a tie is often a loss), how the opponent scores.
- **Text-bearing components:** where rule text lives (cards, tiles, spaces, events,
  scenario pages). The more text, the more the effect DSL (Phase 3) pays off.
- **Modes:** every mode, difficulty, variant, challenge and campaign in the books.
- **Table:** 2D, 3D or both, as the person chose. With 3D: real sizes in cm of every
  component, and the rulebook's setup picture that the 3D layout follows.
- **Keywords/glossary:** where the books define keywords and traits (for tappable links).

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
  visibly soft, ask the person for a better source (another mod version, publisher print files, the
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
1. Read every rulebook page, solo section, scenario page, errata and FAQ (`pdftotext`
   works; look at pages with diagrams and icons as images). Write `docs/rules-notes.md`
   in the app repo: a short structured rules summary (setup, round/phase structure, turn options, interrupts, end
   triggers, scoring, solo/opponent rules, variants) with page references. Where sources
   disagree, apply the precedence order and note the decision with both page refs.
2. Turn setup into data + code (`setup.js`) and write `test/setup.mjs` that checks it
   against the book per variant/scenario (component counts, starting positions, decks,
   markets, piles).
3. List every edge case as a test idea: component limits, empty decks/bags, ties,
   simultaneous triggers and their order, "if you can't" clauses.
4. Transcribe the keyword/glossary sections (and trait/tag lists) into data, with page
   refs, for tappable links everywhere (`reference/app-shell.md`).
5. List every mode, difficulty, variant, challenge and campaign rule
   (`reference/modes-campaigns.md`) and send the open questions (intake Round 3).

## Phase 3: Engine
Read `reference/engine-patterns.md` first: the generator effect runner with replay (undo,
reload, step back), event helpers + trigger checker, referents, player-chosen order,
"only ask real decisions", deck-cycling helpers, opponent display rules, parser traps.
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
- Log every step in plain language, automatic ones too: what changed, by how much, and which
  component or rule caused it; names in the log open that component.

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
The audits against the component text and the rulebooks, and the batch-by-batch
verification flow with per-component match tables, are in `reference/audits.md`.
Below is the baseline test set.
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
Stack: Preact + esbuild, one `style.css`, no framework server. Screens and menus (title,
New game "Briefing" page, Load sheet, History, gallery, Rules, Settings, game menu with
Manual adjustments and Report a bug, end-of-game window) are described in
`reference/app-shell.md`; motion, sound and the sideways-phone layout in
`reference/look-and-feel.md`.

### Layout for every game
- Breakpoints: **phone** = `(max-width:760px) and (min-height:521px), (max-width:1023px)
  and (orientation:portrait), (max-width:560px)` (an upright iPad gets the phone layout
  with bigger components); **phone held sideways** (landscape, height <= 520px) gets a
  compact two-column layout; **laptop/iPad landscape** above that; side column
  (opponent + log) from ~1000px. Use one shared query string in JS and CSS.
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

### 3D table (when the person chose 3D or both)
Read `reference/3d-table.md` and start from `reference/shared-code/three/`. In short: the 3D
table is another view of the same state, prompts and windows; it follows the rulebook's setup
picture at real sizes; cards keep their own colours and full-quality images; choices that are
visible are made on the table; phones keep 2D; three.js is a separate bundle with a hashed name.

### Cards [Card-heavy]
- Laptop hand: full cards always visible along the bottom, scaled to the screen (a
  `useViewport` hook), no panel behind them, the side column runs down behind the hand
  (`--side-h`), the opponent-turn panel stays opaque. The hovered card is LAID OUT ~1.2x
  bigger from the full image (not `transform: scale`, which blurs). Hand size in a small
  badge with −/+.
- Optional fan tilt of hand cards as a Settings toggle (tilted cards look slightly soft).
- Phone: hand in a dock; the market on the Bot tab too.
- Drag a hand card onto the board to play it (see "Drag and drop" below).
- Player piles (deck, discard, history...) sit inside the player area.

### Drag and drop with mouse and touch (every game)
Whatever the player moves (a card to play, a piece to a space, a tile to a cell, a worker
to an action space, a die to a slot) can be dragged with a mouse or a finger. What worked
[Imperium example, `drag.cjs` test]:
- Pointer events only (one code path for mouse, touch and pen). On pointerdown note the
  start; the drag begins only after a move of ~10px, so a tap is still a tap (opens the
  component window or selects it).
- When the drag begins: close any preview, `setPointerCapture`, leave a faded
  placeholder in place and move a **floating copy** (`position:fixed` on `body`) with the
  finger, so no scrolling container clips it. Show a "Drop here to ..." hint and
  highlight the legal targets (from `legalActions`); the target under the pointer glows.
- `touch-action:none` on draggable items (and `preventDefault` on move once dragging) so
  the page doesn't scroll while dragging; elsewhere scrolling stays normal.
- Drop on a legal target = the same action as tapping it; anywhere else = nothing
  happens and the copy flies back. Swallow the click the browser sends after a drag.
- Long-press preview vs drag on touch: a finger that moves > 10px before 420 ms cancels
  the preview and becomes a drag; a finger that stays still opens the preview.
- Test it in Playwright with a mouse on a laptop viewport and with touch
  (`hasTouch:true, isMobile:true`, dispatching pointer events) on a phone upright and
  sideways: drag plays, tap opens, dropping outside does nothing, long-press previews.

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

## Phase 6: Themes, logo and feel from the components
Full guidance: `reference/look-and-feel.md` (themes on every screen, logo and app icon
options from the box/cover art, motion, sound, turn banners, opponent summary).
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

## Phase 7: Saves, undo, accounts, sync, offline, bug reports, deploy (all games)
Full guidance: `reference/hosting-and-launch.md` (draft artifact first; the server and
the person's Firebase steps only when they ask), `reference/saves-undo-sync.md` and
`reference/bug-reports.md`; code in `reference/shared-code/`. In short:
- Every move saved locally first; several games and campaigns at once; save codes.
- Undo through one `act(fn)`; Step back / Cancel inside prompts by replaying answers;
  End turn is one undo point and undo at a new round never lands inside the opponent's
  turn; undo survives a reload.
- Email/password accounts (sign in, create account, "Log in to sync" on the title);
  only the signed-in account's games stay on the device; sign-out uploads then wipes.
- Local-first Firestore sync per game (newest wins, tombstones), `fsSafe` (no
  `undefined`, no nested arrays), emulator test after any save-layer change.
- Offline PWA caching by content hash; private repo + GitHub Actions deploy to Firebase
  Hosting keeping 5 versions; Firestore rules deployed through the Rules REST API.
- Report a bug from the game menu into a create-only Firestore collection; a read-only
  check script and triage rules agreed at intake.

## Phase 8: Modes, campaigns and extras (if the game has them)
Full guidance: `reference/modes-campaigns.md`.
- Campaign mode: several campaigns and single games at once, synced; the person picks the
  starting difficulty and it steps up after each win (or follow the campaign book);
  rewards/persistent changes between games per the rulebook; abandoning a campaign ends
  its open game and keeps the campaign in history as "Abandoned".
- Legacy/persistent state: store it per campaign, never inside a single game's state.
- Short game and other official variants, difficulty levels, practice mode, a gallery
  with strategy notes and key components, a per-item score breakdown on finished games.

## Upgrading an existing game app to this standard
When a game app already exists, compare it with the reference apps (their private repos,
named in the owner's private loader skill, when reachable; otherwise the kit) and port every generic improvement the game can use. First list what applies and
what doesn't (and why), then build, test, show laptop + phone screenshots, then ask
"Deploy it / Not yet". Fix bugs first (e.g. the native image long-press menu). Checklist,
each item "if applicable":
- Look & layout: 4 themes (Tabletop default) from the game's art; component preview on
  hover and long-press everywhere; laptop side column; iPad landscape side column from
  1000px; upright iPad + phones on the phone layout; phone tabs with shared areas on the
  opponent tab; turn tokens in the banner; names in the log open the component; Versus
  picker with filters and Random; gallery with per-item pages. No 3D table yet: ask if they
  want one (`reference/3d-table.md`). Card games also: full-card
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
- Keep a progress checklist from `reference/build-checklist.md` visible and current.
- One game per project. Save each decision (rules, rulings, layout, deploy habits,
  modes) to project memory the same turn, one document per subject.
- When a mid-build question comes up, keep going on the best-supported reading and log
  it; ask in a batch at the next checkpoint (see "Decide or ask?").
- After a test run fails, re-run only what failed while fixing.
- Long browser tests and long sims only when the change is big or the person asks.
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
