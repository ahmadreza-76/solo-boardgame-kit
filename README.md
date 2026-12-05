# Solo board game kit

Everything learned building a personal Imperium solo app, packaged for building solo
apps of any other board game (card, board/map, tile, dice, scenario or campaign games). Claude's `solo-boardgame-app` skill reads this repo for its
latest guidance, so updates here reach every new session.

- SKILL.md: the full skill guidance (the latest version always lives here). Generic
  sections apply to every game; sections tagged [Card-heavy] or [Imperium example] are
  specific to card-driven games like Imperium.
- NEXT-GAME-GUIDE.md: step-by-step guide for the owner to start the next game.
- reference/ux-layout.md: layout rules and where the approved design screenshots are.
- reference/imperium-code/: copies of the Imperium files worth reusing (save/sync/undo,
  Firebase, service worker, build, deploy workflow, rules, card-text compiler, bot,
  card hooks, round flow, key tests). Snapshot of 2026-12-05; the private Imperium
  repo is the source of truth.
- reference/imperium-pipeline/: the TTS extraction scripts (inventory, crop, OCR,
  data generation, contact sheets, full-quality WebP export hiq.py).
  Paths inside the scripts are from the original build machine; adjust before rerunning.

No component images, card text or rulebook content are included; those belong to the game's
publisher and stay in the owner's private projects.
