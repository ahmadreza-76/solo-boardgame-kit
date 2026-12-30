# Engine patterns that worked (both reference builds)

Generic patterns from two finished solo apps: a card-driven deck-builder against a bot
deck with state cards [Imperium example] and a card + location game against a bot deck
resolved through command cards [Captain's Chair example]. Read together with
`automation-layers.md` (how every line of rule text becomes automatic) and SKILL.md
Phase 3.

## 1. One effect runner for everything multi-step
Every multi-step piece of play (a card effect, an opponent turn, a phase step, end turn)
is a **generator** that `yield`s a prompt and receives the answer.
- State keeps only data: `G.fx = { spec, snap, answers, prompt }`. `snap` is the JSON of
  the state before the effect started; `answers` is every answer given so far.
- The live generator is NOT saved. After a reload, an undo or a sync it is rebuilt by
  restoring `snap` and replaying `answers`. With the seeded RNG in state, replay is exact.
- **Cancel** = restore `snap`. **Step back** = drop the last answer and replay. Only some
  kinds of effect can be cancelled as a whole (playing a card, an activation); list them.
- A manual adjustment made while a prompt waits is stored as a patch at that answer
  index so a rebuild doesn't lose it.
- An exception inside an effect restores `snap` and shows "Something went wrong" instead
  of leaving half-applied state.
- Reference: `shared-code/runner.js` [Captain's Chair example]; the Imperium `fx.js` is
  the same design.

## 2. Every state change goes through a helper that raises an event
Reactions ("After you X ...", "When your opponent Y ...") only fire if the change raised
its event. One raw `res.x += 1` or `card.exhausted = true` silently skips every card
that should react. Rules:
- Core helpers for every change: gain/spend resource, gain from supply, move a card
  between zones, discard from hand, exhaust, log/trash/remove, deploy, take control,
  reshuffle/cycle, attacked... Each pushes an event. Effects call helpers only.
- `flush()` the event queue after every op, every played card, every opponent card and
  every phase step.
- A **trigger checker** test snapshots the state before and after each engine step,
  derives the events that MUST have been raised from the differences (a card went to the
  discard pile from hand = discard event, resource went up = gain event...) and fails on
  any missing one. Allowed exceptions live in a list with a reason each.
  Reference: `shared-code/trigcheck.js`.
- "When this card is logged/trashed" looks at the card where it went, with a snapshot of
  what it had on it.

## 3. Referents: "the card", "it", "the gained card"
Effects often say "find a card, then do X with it". Keep a referent (`ctx.last`) for
"the card just found/gained/drawn", and make sure **costs and sub-steps never overwrite
it** ("discard a card to free-play the gained card" once played the discarded card).
Test WHICH card moved, not only that something happened.

## 4. The player chooses the order wherever the rules allow
Ask when the order can change the result; when it can't, resolve them yourself and show it.
Several things on one trigger (reactions, upkeep effects, "up to N" moves, found cards to
place, deck-top order): the player picks one at a time, each resolves fully before the
next pick, with a "None/Done" option where optional. One helper (`eachInOrder`) used
everywhere. If only one option is legal, don't ask.

## 5. Only ask real decisions
- Skip prompts with one legal answer; auto-advance rounds and phases; picking a card to
  play auto-picks the obvious turn type.
- Options that would do nothing: check the FAQ/rulings the person sent, else ask them.
  In one game the ruling was "playable, but warn": show the reason on the button and confirm before
  spending the action. Costs and hard requirements stay blocked, greyed out with the
  reason.
- **Costs** with several parts need every part payable before the effect starts
  (`canCost`). "Pay X to do Y" must never drop Y.
- Payment substitutes (one resource paying for another) ask before using them, and No
  cancels the play.
- Before an action of the player would end or lose the game (last card of a doom deck,
  last turn), warn first; No cancels the whole action. Every new code path that can
  trigger it must call the same warning helper.

## 6. Decks and reshuffles
Draws inside effects go through generator helpers (`drawCards`, `deckReady`, `topCard`)
so a reshuffle that offers a choice (enlist, pay to add) can prompt at once on every
draw path. Never call the low-level draw for the player inside an effect. Encode the
exact FAQ rules: does drawing the last card reshuffle? does "find" reshuffle? what if both
deck and discard are empty?

## 7. The opponent
See SKILL.md "The opponent". Extra lessons:
- Show only the row/option the opponent actually used; list other matches as "not used"
  with the reason. Show which "if unable" branch ran and why.
- Effects the player aims at the opponent follow the solo rules literally (e.g. attacks on
  a hand the bot doesn't have do nothing; the player chooses outcomes the bot can't).
- The opponent taking something by an effect resolves it the same way as by its turn,
  unless the solo rules say otherwise. Check every "takes control/gains" path.
- Tie-break helpers per kind (most valuable, leftmost, most recent), each with a test.

## 8. Words on screen
- Prompts and log lines use the components' own wording, never engine op names
  ("You may js" shipped once). A test renders every "you may" prompt and every op
  description and fails on internal names, `undefined` or `[object Object]`.
- Names in the log, prompts and rule text open the component or the glossary entry.
- Data aliases: the data and the printed component can spell a name differently. Keep an
  alias table and test that every name referenced by rules, the opponent or effects
  resolves to a real component.

## 9. Text parser traps
- A parser that ignores unknown words loses clauses silently ("... and place them here"
  swallowed by a lazy filter group). Hook the filter parser over every component text and
  flag leftover verbs (`beam|give|play|return|then|draw|discard ...`); known harmless
  leftovers go in an allowlist with a reason.
- Anything not understood becomes a visible `manual` op, and the fuzz test fails on any
  manual op (target: zero).

## 10. Scoring
Score returns per-item lines (what, where, points, why). Finished games store their lines
so the end screen and History can show a card-by-card breakdown. Old finished games keep
their stored score (no read-time rescoring) unless the person asks.
