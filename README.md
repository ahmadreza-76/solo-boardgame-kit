# Solo board game kit

Everything learned building two personal solo board game apps (Imperium and Captain's
Chair), packaged as a guided builder for a solo app of any other board game (card,
board/map, tile, dice, scenario or campaign games). Claude's `solo-boardgame-app` skill
reads this repo for its latest guidance, so updates here reach every new session.

- SKILL.md: the entry point. How the skill runs (interview, study, questions, build,
  audit, go live), when to decide vs ask, ground rules and the build phases.
- NEXT-GAME-GUIDE.md: what the owner does and sees when starting the next game.
- reference/intake.md: the interview rounds and their defaults.
- reference/build-checklist.md: milestones and the definition of done.
- reference/engine-patterns.md, reference/automation-layers.md: rules engine, effects,
  reactions, opponent.
- reference/audits.md: testing against component text and rulebooks, in batches.
- reference/app-shell.md: title, menus, Load, History, game menu, manual adjustments.
- reference/hosting-and-launch.md: draft as a Claude artifact first, then moving to
  Firebase and guiding the owner's one-time setup.
- reference/saves-undo-sync.md: saves, undo, accounts, sync, offline, hosting.
- reference/bug-reports.md: in-app bug reports and the check.
- reference/look-and-feel.md, reference/ux-layout.md: themes, logo, layout, motion, sound.
- reference/3d-table.md: the 3D table for computers: when to offer it, how it is built,
  layout, camera, choosing on the table, traps and tests.
- reference/modes-campaigns.md: modes, difficulties, campaigns.
- reference/shared-code/: current copies of the generic code (runner, saves, sync,
  accounts, bug report, audits, motion, sound), with the 3D table and a small runnable demo
  in three/. reference/imperium-code/: older, larger
  Imperium snapshot. reference/imperium-pipeline/: TTS extraction scripts.

No component images, card text or rulebook content are included; those belong to the
games' publishers and stay in the owner's private projects.
