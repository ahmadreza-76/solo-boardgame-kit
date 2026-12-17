# Testing against the component text and the rulebooks

"All tests pass" was never enough: both reference apps shipped real rules bugs that
only these audits found. Run them in this order, in batches, and report each batch to the
person before moving on.

## The verification flow (batches)
1. **Player components** (cards, tiles, spaces, faction powers).
2. **Opponent** (bot cards, rows, charts, tie-breaks).
3. **Scoring and core rules** (setup, phases, end triggers, scoring).
4. **Modes, variants, challenges, campaign** (every mode the books describe vs the app).

After each batch: fix what is clearly wrong, then send a **per-component match table**
(component, printed text summary in your own words, what the app does, match / fixed /
question) as a file, list the open questions as decision cards (with the component
picture), and ask "Deploy the fixes?". Save reports in the project files.

## Tools (build them early, keep them in `test/audit/`)
- **understand**: dump every component's printed text next to what the engine parsed it
  into, in a compact readable form (`IF ... THEN`, `MAY{}`, `PAY{} TO {}`...). Read it
  line by line against the card images. Reference: `shared-code/audit-understand.test.js`.
- **coverage**: run every op of every component many times from rich random states with
  random answers; record for each step whether it ever did something and for each
  condition whether it was ever true and ever false. A condition never true or a step
  that never acts is a dead effect. Reference: `shared-code/audit-coverage.test.js`.
- **useless options**: in random games, fingerprint the state before each option the app
  offers, resolve it with eager answers, and report options that change nothing but the
  action count. Reference: `shared-code/useless.test.js`.
- **dropped text**: see engine-patterns.md section 9.
- **trigger checker**: see engine-patterns.md section 2.
- **zero manual steps**: fuzz every effect and every opponent row; fail on any manual op
  or "is this true?" question.
- **which-card-moved** regression tests for every referent bug.
- **prompt wording**: every prompt and op description in component wording.
- **conservation sim**: thousands of full games over every faction x opponent x mode:
  no exceptions, every component in exactly one place, limits respected, the game ends,
  the score computes.
- **play tests**: N full games per faction/character; every component played alone in a
  small game.
- **setup test** per mode and variant against the book's setup pages.
- **data vs images**: every structured field (cost, VP, icons, flags, player-count marks,
  "stays in play" markers) against the printed component. Tag data from TTS is often
  wrong (dropped repeated icons, misplaced icons, missing player-count marks).
- **OCR vs transcribed text** as a cross-check (OCR can't read icons inside text, so look
  at those by eye).
- **glossary/encyclopedia counts**: when a book lists how many components carry a
  keyword/trait, compare with the data.

## Rules review
- Keep `docs/rules-notes.md` in the app repo: a structured summary of every rulebook
  (setup, turn, keywords, end, scoring, solo, each expansion, FAQ) with page references,
  the precedence order at the top, and each ruling the person made.
- At the end of each big milestone, walk the rulebooks page by page against the code. In
  both apps this found bugs after everything "passed" (opponent rows, missing solo
  rules, a mode that crashed with one faction, campaign options that were fixed instead
  of chosen).
- A **rules-modes audit** lists every mode, variant, challenge and campaign rule in the
  books and marks each as built / missing / different. Show the gap list and ask which
  to build.

## BGG rules forum
Before asking the person, search the game's BGG rules forum for the question
(`bgg.md`): a designer or publisher answer usually settles it (cite the thread); other
answers go on the open questions page as evidence.

## Open questions page
When rulings are needed, publish one page (or file) with each question, the component
picture, the two readings and your recommendation. The person answers in one sitting;
each answer goes into rules-notes.md, project memory and a regression test.

## Bug reports become tests
Each bug from the in-app reports gets a failing test first, then the fix, then a check of
every other component with the same pattern (one report about a dropped clause led to 10
more fixed cards).
