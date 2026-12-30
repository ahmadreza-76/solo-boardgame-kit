# Build checklist (the plan the skill follows and reports against)

Copy this list into the app repo as `docs/build-status.md` at the start, tick items as
they are done, and use it as the progress checklist shown to the person. Items that
don't apply to the game are struck out with a reason: this list comes from two card
games with a bot and a campaign, and the new game may have no bot, no campaign, no
cards, or things this list never mentions (add those). "Ask" marks where the person
decides; everything else runs without stopping.

## M0. Intake (reference/intake.md)
- [ ] 2D, 3D or both (Ask, always, before anything else)
- [ ] Round 1: game, boxes, TTS file, rulebooks and resources, house rules
- [ ] Round 2: rule order, modes, devices, accounts/sync, bug reports, deploy habit,
      look, logo, sound, then "anything else?" (Ask)
- [ ] Round 3 (after M1-M2 study): profile, questions, then "anything else?" again (Ask)
- [ ] Project memory: game profile, rule order, modes, devices, design picks
- [ ] Private app repo created; `docs/` with rules-notes, open-questions, build-status

## M1. Components (SKILL.md Phase 1)
- [ ] TTS inventory, every unique URL downloaded once, full-quality crops and WebP export
- [ ] Errata images replace originals and are protected from reruns
- [ ] Data files for every component type; counts match the rulebook's component list
- [ ] Text transcribed with an icon vocabulary; fields audited against the images
- [ ] Contact sheets / board overlay / tile rotations shown to the person (Ask: spot-check)

## M2. Rules (SKILL.md Phase 2)
- [ ] `docs/rules-notes.md` with page refs and the precedence order
- [ ] Game profile + open questions sent (Ask: rulings, mode list)
- [ ] Setup as data + code, `setup` test per mode/variant

## M3. Engine (engine-patterns.md, automation-layers.md)
- [ ] State as plain JSON, seeded RNG, flow module, legal actions
- [ ] Generator effect runner with replay, cancel, step back
- [ ] Event helpers + flush; trigger checker test
- [ ] Effect grammar + overrides + typed passives + hooks; zero manual ops in fuzz
- [ ] Opponent as data + evaluator, branch shown with reason; zero manual rows
- [ ] Scoring with per-item lines
- [ ] Sim over every faction x opponent x mode; conservation; play tests

## M4. First playable (Ask: play it)
- [ ] App shell (app-shell.md): title, New game, game screen, Load, History, Settings
- [ ] Layout for laptop, iPad, phone upright and sideways (look-and-feel.md)
- [ ] Undo, step back, every move saved, save codes (saves-undo-sync.md)
- [ ] Component preview (hover / long-press), no native image menu on phones
- [ ] Drag and drop with mouse and touch on every movable component; tap as alternative
- [ ] Browser tests on laptop, phone upright and phone sideways: play by drag and by tap,
      preview by hover and by long-press
- [ ] Published as a draft Claude artifact (no login, sync, bug reports or other
      database features; saves on the device and save codes only) for the person to play

## M4b. 3D table, if chosen (3d-table.md; Ask: play it)
- [ ] Layout from the rulebook's setup picture, at real sizes; differences asked about
- [ ] Pieces, hand, previews, clicks and drag to play; the same windows as 2D
- [ ] The opponent's turn, follow camera with its switch, animations
- [ ] Choosing on the table; a window when an option isn't visible
- [ ] Everything 2D points out has a 3D form
- [ ] Phones unchanged in 2D and never load the 3D bundle; hashed bundle name, update test
- [ ] Only 3D: this replaces the 2D game screen and phone items of M4

## M5. Look (Ask: pick from mockups)
- [ ] Theme mockups from the game art; chosen themes on every screen
- [ ] Logo and app icon options; chosen set installed
- [ ] Motion, sound, turn banners, opponent summary, score count-up

## M6. Move to the server, ONLY when the person asks (hosting-and-launch.md)
- [ ] Private app repo; server build entry point added next to the artifact build
- [ ] Guide the person's one-time steps one at a time (Firebase project, web app config,
      Email/Password sign-in, Firestore, Hosting, deploy key + Rules Admin role, GitHub
      secret, bug report reader key) (Ask)
- [ ] Firebase project, Hosting, Auth, Firestore rules, deploy secret (person's clicks)
- [ ] Accounts: sign in / create account / sign out wipes device; sync emulator test
- [ ] Offline PWA with update progress
- [ ] Report a bug: sheet, create-only rules, check script, triage rules in memory
- [ ] Deploy workflow keeping 5 versions; first deploy approved (Ask)
- [ ] Person signs in on each device and installs the app; draft games moved by save code

## M7. Audits (audits.md), in batches, each with a report (Ask: rulings, Deploy)
- [ ] Player components
- [ ] Opponent
- [ ] Scoring and core rules
- [ ] Modes, variants, challenges, campaign
- [ ] Page-by-page rules review

## M8. Extras (modes-campaigns.md, app-shell.md)
- [ ] Campaign mode, practice, difficulties table
- [ ] Gallery pages, rules glossary links, traits
- [ ] Manual adjustments in the game menu

## Definition of done for any change
The owner's three main rules hold (top of SKILL.md): nothing searched on the web or guessed,
everything automatic but visible with the real choices asked, and a look from the game's own art.
Engine tests for the touched area pass (re-run only failing ones while fixing); a
regression test for each bug; screenshots looked at for visible changes; build status
updated; "Deploy it / Not yet" asked before pushing to the live branch.
