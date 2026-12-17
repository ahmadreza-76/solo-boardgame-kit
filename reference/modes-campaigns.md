# Game modes, difficulties and campaigns

## Find every mode first
Read all books for: difficulty levels, practice/learning games, short game, optional
modules and challenges, scenarios, cooperative variants playable solo, campaigns. List
them with one line each and ask which to build (intake Round 2). Then run the
rules-modes audit (audits.md) at the end: in one app it found 7 missing or wrong solo
rules (a challenge card missing its effect, a learning mode's virtual opponent not
modelled, a faction crashing in one mode, campaign board side fixed instead of chosen).

## Difficulty
- A comparison table of all levels in the difficulty sheet (what each changes).
- Store the mode and difficulty in `G.opts`; setup reads them; `setup.mjs` checks each.

## Practice
A low-stakes mode (the rulebook's learning variant, or a gentler opponent) as its own tab
on New game.

## Campaign
Data model that worked in both apps:
- A campaign is an index record (type `campaign`) with no game state: settings, record,
  rank/difficulty, awards/upgrades taken, a timeline of its games (id, result, score,
  how it ended). Its current game is a normal game with a `campaign` id.
- Several campaigns and single games at once, all synced.
- Difficulty steps up after a win (or follows the campaign book's rank table); the owner
  picks the start level.
- Rewards between games per the book (add/remove components, upgrades). A component
  added to a starting deck is a physical copy: take that exact copy out of the supply.
- Settings that are per game vs per campaign follow the book; modes the book forbids in
  campaigns (e.g. short game) are hidden there.
- The next game's opponent is picked with the same picker as New game (respect "can't
  pick a beaten opponent" rules).
- **Abandon**: ends the open game (deleted from ongoing), the campaign stays in History as
  Abandoned, its timeline shows the game as Abandoned.
- Campaign games appear only under their campaign (never in the Load sheet's Games tab).
- Tap a finished game on the timeline for its score breakdown.
- Legacy/persistent changes live on the campaign record, never inside a game state.
- Firestore: keep award lists as arrays of objects (no nested arrays).
