# Intake interview: how a new game starts

The skill opens every new game with this interview. Goal: collect everything once, up
front, so the build can then run on its own and only come back with real decisions.

## How to ask
- Ask in **rounds**, not one long form. Each round is one message (or one decision card
  per real choice). Wait for the answer before the next round.
- Use the host's decision-card tool for a choice with fixed options (when it exists:
  `request_decision` in Claude projects), with a recommended option. Use a plain message
  for open questions (names, uploads, free text).
- Never re-ask something the person already said, wrote in project memory, or put in the
  uploaded files. Read first, then ask only what is missing.
- Say what you will do with each answer ("I'll use this to set the rule order").
- Save every answer to project memory the same turn (one document per subject: game
  profile, rule order and rulings, modes, devices and accounts, design picks).
- If the person says "you decide" or "default", use the default in brackets below and say
  which one you used.

## Round 1: the game and the materials
**First, always: "Do you want this game in 2D, 3D or both?"** One decision card, for every
new game, even when earlier games had the same answer:
- **Both** [recommended]: a 2D / 3D switch on the computer; phones use 2D.
- **Only 2D**: laptop and phone; 3D can be added later.
- **Only 3D**: computer only, so no phone version. Say this on the card.

It decides what to extract (sizes, backs, cut-outs) and what to build; see `3d-table.md`.
Skip it only if they already said it for this game.

Then ask for all of this in one message:
1. **Name of the game**, edition/printing, and every box they own (base, expansions,
   promos). Which boxes should be in the app [all owned boxes].
2. **The Tabletop Simulator (TTS) file.** Explain where to find it: subscribe to the mod
   on Steam Workshop, start it once in TTS, then upload the JSON from
   `Documents/My Games/Tabletop Simulator/Mods/Workshop/<number>.json` (Windows/Mac). If
   several mods exist, ask for the one with the most expansions and the bot/solo
   components. No TTS mod: the publisher's print-and-play files, or scans/photos.
3. **Rulebooks and other resources** as files: base rulebook, every expansion rulebook,
   the solo/automa rules (and bot cards or charts if they are separate), campaign or
   scenario books, official errata and FAQ (rules errata AND corrected component images),
   reference sheets, glossaries/encyclopedias of keywords or traits, community guides
   they trust (setup guides, rules clarifications), box art and promo art. Say that
   you will use only what they send (no web search for the game), so anything they want
   used must be uploaded.
   Ask them to put everything in one project folder, e.g. `<game>/sources/`.
4. **Any house rules** they always play with [none].

While they gather, read anything already uploaded.

## Round 2: how they want to play
After a first skim of the rulebooks, ask (one card per real choice, the rest in one
message):
1. **Rule order when sources disagree** [errata/FAQ > newest expansion rulebook > base
   and solo rules > guides they sent]. Note any rulebook that states its own precedence.
2. **Game modes.** List every mode the books contain (single game, each difficulty,
   practice/learning, short game, campaign/legacy, scenarios, challenges, cooperative
   variants that work solo, optional modules) with one line each, and ask which to build
   [all official solo modes; optional modules off by default but available].
3. **Devices**: laptop, iPad upright/sideways, phone upright/sideways [all of them; with
   only 3D: computer, don't ask].
4. **Accounts and sync** for the server stage [yes: sign in with email + password, every
   move saved, synced between devices, works offline]. Not in the draft artifact.
5. **Bug reports from inside the app** [yes]. Whose reports should be investigated right
   away (their own account's email) and what to do with reports from anyone else [show
   them first and wait for approval]. Keep the email in private project memory only.
6. **Where it runs** [a draft Claude artifact first, without login/sync/bug reports;
   move to a private repo + Firebase only when they say so, with Claude guiding their
   one-time steps; after that, ask "Deploy it / Not yet" before every release].
7. **Look**: start from the standard four themes made from the game's own art (Simple,
   Tabletop, Rulebook, a night/dark one), or something else [standard four, shown as
   mockups first]. Any colours, fonts or art they love or hate.
8. **Logo and app icon**: from the box cover, a faction/character, or an emblem in the
   game [offer 3 options made from the game's art].
9. **Sound and animation** [both on, with switches in Settings; sound off on phones until
   turned on].

Only ask about things the game has: no campaign question for a game without one, no
opponent questions for a game with no opponent (see SKILL.md "Nothing here is assumed").

End Round 2 with: **"Anything else I should know before I study the materials?"**
(house rules, apps or features they liked or disliked, components they're unsure
about, anything). Wait for the answer, then start Round 3.

## Round 3: game profile and open questions
Study the materials fully (Phases 1-2 of SKILL.md: inventory every component, read every
rulebook page). Then send:
- The **game profile** (one page, see SKILL.md Phase 0) and ask them to correct it.
- The **open questions** found so far, as decision cards with a recommendation each.
  Only real ambiguities: two sources disagree, the books don't cover a case, a component
  effect can be read two ways, a mode or module whose inclusion changes the game.
  Group small ones on one page (with component pictures when it is about a card/tile)
  and ask for rulings in one go. Record each ruling with its source page in the app
  repo's `docs/rules-notes.md` and in project memory, and add a regression test.

## Round 4: anything else (second time)
Last message before the build: a short summary of the plan (what will be built, in which
order, which milestones they will see) and one open question:
"Anything else I should know before I start? (house rules, things you dislike in other
apps, a component you're unsure about, anything)". Then build.

## During the build
- Never look the game up on the web to settle a question: the person's files and
  answers are the only sources. If they don't cover it, it is a question for them.
- Keep a running `docs/open-questions.md` in the app repo. When a new uncertainty comes
  up mid-build, do NOT stop: implement the reading the rulebook supports best, mark it
  in that file, and ask about it at the next checkpoint with a decision card.
- Ask right away only when the answer changes what you build next (a whole mode, a
  layout direction) or the step can't be undone (deploying, deleting, an account change).
