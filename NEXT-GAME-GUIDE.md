# Building your next solo game app: step by step

This is the path we took for Imperium, made general so it works for any solo board game:
card games, map and board games, tile games, dice and roll-and-write games, scenario and
campaign games. Each step says what you do and what Claude does.

## Step 1. Gather the materials (you)
Put everything in a new folder in the project files, for example `<game name>/sources/`.

Must have:
- **Rulebook(s)** for the base game and every expansion you own, as PDFs.
- **Solo rules**: the automa/bot book, bot cards or decision charts, or the solo scenario
  book, whatever the game uses.
- **Errata**: the official rules errata/FAQ and any corrected component images
  (publisher site, BGG files).
- **Every component at the best quality you can get.** Best is a Tabletop Simulator mod:
  subscribe to it on Steam Workshop, then find its JSON in
  `Documents/My Games/Tabletop Simulator/Mods/Workshop/<number>.json` (Windows/Mac) and
  upload that file. Otherwise the publisher's print-and-play files, or scans/good photos
  of every card, board, map, tile, player mat, die face and bot card.

Nice to have:
- A setup guide or FAQ from BoardGameGeek that you trust.
- Box art, rulebook pages with art, faction or character artwork (for the themes).
- Any house rules you play with.

## Step 2. Tell Claude the basics (you, one message)
- Which game, which boxes/expansions are in scope.
- Rule order when sources disagree (usually: errata > newest expansion rulebook > base rules).
- Devices you'll play on (laptop, iPad upright/sideways, phone).
- Variants you want (difficulty levels, scenarios, short game, campaign...). "Later" is fine.

## Step 3. Game profile (Claude, you confirm)
Claude writes a one-page profile of the game: its components, how the solo opponent works
(bot deck, flowchart, dice table, scenario events, or no opponent), whether there's a map
or grid, what's random or hidden, the turn structure and scoring. This decides which parts
of the method apply. **Your part:** correct anything that's off.

## Step 4. Component data (Claude, you spot-check)
Claude extracts every component from the TTS file at full quality (never shrunk for
phones), turns cards, boards, tiles, tracks and dice into data, and checks every field
against the images. You get overview sheets: all cards with what the app thinks each one
is, the board drawn with its spaces and connections, tiles at every rotation.
**Your part:** skim them and flag anything that looks wrong.

## Step 5. Rules summary (Claude, you confirm)
Claude reads every rulebook, solo section, scenario and errata and writes a short rules
summary with page numbers, including each place the sources disagree and which one wins.
**Your part:** confirm the disagreements are settled the way you play.

## Step 6. Engine and opponent (Claude)
Claude builds the rules engine, every component effect and the solo opponent, then runs
thousands of simulated games plus effect-by-effect tests. Nothing for you to do until
there's a first playable version.

## Step 7. Pick the look (you choose)
Claude makes theme mockups from the game's own art (colours, textures, fonts from the box,
board and rulebook): Simple, Tabletop, Rulebook stone and Campaign night versions,
screenshotted on laptop and phone. The layout starts from the Imperium one you liked
(phone tabs, laptop side column), adapted to this game: a full-card hand for card games, a
zoomable board for map games. **Your part:** pick.

## Step 8. First playable version (you play)
A private test version to play a full game. **Your part:** play, and send anything that
feels wrong: a rule, a component, the opponent, or the layout. Screenshots help.

## Step 9. Go live (you approve)
Claude sets up a new private GitHub repo and Firebase project (same free setup as Imperium:
sign in once, every move saved, synced between devices, works offline, installable on your
phone and iPad). Every change after that comes with screenshots and a **Deploy / Not yet**
card, so nothing goes live without your OK.
**Your part:** a couple of one-time clicks (create the Firebase project, add the deploy key
to the repo); Claude walks you through them.

## Step 10. Polish and extras
Campaign mode, a faction/character/scenario gallery, more variants, layout tweaks,
whatever the game has.

## Tips
- One game per project keeps notes and threads tidy. Start a new project for the next game
  and say "use the solo-boardgame-app skill". Add your private Imperium repo too if you
  want Claude to compare against the full Imperium code.
- The more complete the TTS mod (all expansions, bot components, boards), the less hand work.
- Tell Claude early if your copy has promos or a specific printing; component text can differ.
