# Building your next solo game app: step by step

This is the path we took for Imperium, cleaned up so the next game goes faster.
Each step says what you do and what Claude does.

## Step 1. Gather the materials (you)
Put everything in a new folder in the project files, for example `<game name>/sources/`.

Must have:
- **Rulebook(s)** for the base game and every expansion you own, as PDFs.
- **Solo rules / automa / bot rules**, if they're a separate book or cards.
- **Errata**: the official rules errata and any corrected card images (publisher site, BGG files).
- **The cards at the best quality you can get.** Best is a Tabletop Simulator mod:
  subscribe to it on Steam Workshop, then find its JSON in
  `Documents/My Games/Tabletop Simulator/Mods/Workshop/<number>.json` (Windows/Mac) and
  upload that file. If there's no mod, scans or good photos of every card, board and bot card.

Nice to have:
- A setup guide or FAQ from BoardGameGeek that you trust.
- Box art, rulebook pages with art, faction artwork (for the themes).
- Any house rules you play with.

## Step 2. Tell Claude the basics (you, one message)
- Which game, which boxes/expansions are in scope.
- Rule order when sources disagree (Imperium: errata > newest expansion rulebook > base rules).
- Devices you'll play on (laptop, iPad upright/sideways, phone).
- Variants you want (difficulty levels, short game, campaign...). "Later" is a fine answer.

## Step 3. Card data (Claude, you spot-check)
Claude extracts every card from the TTS file at full quality (one sharp image per card,
never shrunk for phones), transcribes the card text, and checks every field against the
card images. You get contact sheets of all cards with what the app thinks each card is.
**Your part:** skim them and flag anything that looks wrong.

## Step 4. Rules summary (Claude, you confirm)
Claude reads every rulebook, solo section and errata and writes a short rules summary with
page numbers, including each place the sources disagree and which one wins.
**Your part:** confirm the disagreements are settled the way you play.

## Step 5. Engine and bot (Claude)
Claude builds the rules engine, every card effect and the bot, then runs thousands of
simulated games plus card-by-card tests. Nothing for you to do until there's a first
playable version.

## Step 6. Pick the look (you choose)
Claude makes 3-4 theme mockups from the game's own art (colours, textures, fonts from the
box and rulebook), screenshotted on laptop and phone. **Your part:** pick one or more.
The layout starts from the Imperium layout you already liked (phone tabs, laptop side
column, full hand along the bottom), adjusted to this game's board.

## Step 7. First playable version (you play)
A private test version to play a full game. **Your part:** play, and send anything that
feels wrong: a rule, a card, the bot, or the layout. Screenshots help.

## Step 8. Go live (you approve)
Claude sets up a new private GitHub repo and Firebase project (same free setup as Imperium:
sign in once, every move saved, synced between devices, works offline, installable on your
phone and iPad). Every change after that comes with screenshots and a **Deploy / Not yet**
card, so nothing goes live without your OK.
**Your part:** a couple of one-time clicks (create the Firebase project, add the deploy key
to the repo); Claude walks you through them.

## Step 9. Polish and extras
Campaign mode, faction gallery, more variants, layout tweaks, whatever the game has.

## Tips
- One game per project keeps notes and threads tidy. Start a new project for the next game,
  add your private Imperium repo to it as a second repository (so Claude can read the
  Imperium code), and say "use the solo-boardgame-app skill".
- The more complete the TTS mod (all expansions, bot cards, boards), the less hand work.
- Tell Claude early if your copy has promo cards or a specific printing; card text can differ.
