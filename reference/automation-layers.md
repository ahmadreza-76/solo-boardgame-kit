# Automating every effect: layers and checklist

Learned on the second solo app (a deck-builder with ~1,600 card operations, a bot with
command cards, missions and end-game scoring). The first pass (grammar only) left about
25% of operations as "do this by hand"; these layers took it to zero.

## The rule
The engine resolves everything. A prompt is shown only when the rules give the player a
choice. No "do it by hand", no "is the goal met?", no "check this condition". Tests fail
when a manual step appears.

## Layers (check them in this order in the parser/interpreter)
| Layer | What goes there | Shape |
|---|---|---|
| Sentence overrides | an exact printed sentence/clause the grammar gets wrong or can't read | `SENT[text] = function*(G, ctx, H){...}` or `{ can, run }` for costs |
| Condition overrides | "If <cond>, ..." | `CONDS[text] = (G, ctx, H) => bool` |
| Trigger overrides | "After/When <trigger>, ..." | `TRIGS[text] = (G, side, event, H, self) => bool` |
| Whole-text rewrites | texts the splitter can't split (no comma, several reactions, names with commas) | `REACTS[text] = { trig, body }` or `{ hooked: true }` |
| Static abilities as data | passives/specials | `PASS[text] = { op: 'flag' | 'extraSlot' | 'handSize' | 'icons', ... }` read where the rule applies |
| Event bus | reactions, triggered passives, abilities from hand | core pushes `{ev, uid, side, ...}`; `flush()` fires them |
| Replacement hooks | "would ... instead", attack cancels | called inside the action being replaced |
| Opponent-forced effects | "force your opponent to ..." | one `FORCE()` with the solo bot's rules |
| Goal / cost / scoring checks | missions, enlist costs, end-game | one hand-written function per goal; `{ met, why, used }` |
| Opponent grammar | bot rows | atoms + primitives; a test lists leftovers |

Pass a helper object `H` (pick, choose, yes, run a sub-sentence, gain, move, match,
traits/icons, log...) into every override so hand-written code reuses the real rules
instead of re-implementing them.

## Event bus details
- Push events from the lowest-level state functions (draw, discard, log, dismiss,
  deploy, warp, send, promote, take/return, gain, spend, exhaust, control, cycle deck,
  attacked) so every path, including the opponent's, emits them.
- `flush()` after each op step, each play, each opponent card, each phase step; clear
  the queue at setup, at the start of a turn, and after manual adjustments.
- Reactions pay their cost (exhaust) and ask "use it?"; triggered passives just run;
  self-triggers ("when this is logged") look at the card in its new zone, with a token
  snapshot taken before it left.
- Guard against loops (cap the number of events per flush).

## Goals ("have X on the same ship", "different species")
- Encode the rulebook's definitions literally: what "in play", "on the same ship",
  "at the same location" include (beamed/attached pieces), how a wildcard counts (one
  trait for one goal), whether one card can count for two requirements.
- Return the contributing pieces so the engine applies the after-effects itself (e.g.
  dismiss contributing attached cards), preferring pieces that are not consumed.
- Show "Still needed: ..." from the same check, and enable the claim button only when met.

## Workflow
1. A static tool lists every op with a manual part, grouped by type; a runtime fuzz
   (random states, every op) counts manual prompts by text.
2. Work group by group: play -> activations/attacks/control/upkeep -> reactions and
   supports (build the event bus first) -> passives -> specials -> costs -> opponent ->
   goals -> scoring.
3. Run the whole engine suite after each group; commit per group.
4. When the count is zero, make the fuzz and opponent tests fail on any manual step.
