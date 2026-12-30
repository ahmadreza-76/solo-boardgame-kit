# Building your next solo game app: what to expect

This is the owner's side of the `solo-boardgame-app` skill. It works for any solo board
game: card games, map and board games, tile games, dice and roll-and-write games,
scenario and campaign games.

## Start
1. Make a new Claude project for the game (one game per project keeps notes tidy).
   Optionally add the private repos of your earlier game apps so Claude can compare.
2. Say "use the solo-boardgame-app skill to build <game>". Claude starts the interview.

## The interview (a few short rounds)
**The first question: 2D, 3D or both?** Both means a switch on the computer, with 2D on
phones. Only 3D means a computer-only game.

**Round 1: the game and the materials.** Claude asks for:
- the game's name, edition and every box you own, and which go in the app;
- the **Tabletop Simulator file**: subscribe to the mod on Steam Workshop, open it once
  in TTS, then upload `Documents/My Games/Tabletop Simulator/Mods/Workshop/<number>.json`
  (pick the mod with the most expansions and the solo/bot components). No mod: the
  publisher's print-and-play files, or good scans/photos of every component;
- **rulebooks and other resources**: base and expansion rulebooks, solo/automa rules,
  campaign or scenario books, errata and FAQ (rules and corrected card images),
  reference sheets, keyword/trait encyclopedias, guides you trust, box art.
  Claude uses only what you send (it doesn't search the web for the game) and asks you
  about anything missing or unclear;
- house rules you play with.

**Round 2: how you want to play.** Rule order when sources disagree, which modes to
include (Claude lists every mode it found in the books), devices, accounts and sync, bug
reports from inside the app (whose reports to act on right away), the deploy habit, the
look, the logo, sound and animation. Every question has a default; "you decide" is fine.
It ends by asking if there's anything else it should know before it studies the
materials. It only asks about things your game actually has (no campaign questions for a
game without a campaign, no bot questions for a game without a bot).

**Round 3: game profile and questions.** After studying everything, Claude sends a
one-page profile of the game to correct and the real ambiguities it found (two sources
disagree, an effect that can be read two ways), each with pictures and a recommendation.

**Round 4: anything else?** Claude summarises the plan and asks once more if there is
anything else to know. Then it builds.

## The build (Claude works on its own and checks in at milestones)
- **Components**: every card, board, tile, die and token extracted at full quality
  (never shrunk for phones) and checked against the images. You get overview sheets to
  skim.
- **Rules and engine**: every rule, effect, reaction and the solo opponent automated; you
  see everything that happens and only make real decisions, such as the order of effects
  when it matters. Thousands of simulated games and effect tests.
- **First playable version as a Claude artifact** (a draft: no login, sync or bug reports
  yet; games save on the device), on laptop and phone (each with its own layout), with card
  or component preview and drag-and-drop working with a mouse and with touch: title screen, New game, the game, Load, History, Settings,
  undo, every move saved. You play and send anything that feels wrong.
- **3D table** (if you chose it): the game laid out as in the rulebook, with real pieces,
  a camera that follows the game, and cards you pick on the table. You play and correct it.
- **Look**: theme mockups from the game's own art, logo and app icon options. You pick.
- **Move to the server when you say so**: Claude adds login, sync between devices, bug
  reports and offline install, sets up a private repo, and walks you through your
  one-time Firebase steps one at a time (create the project, turn on sign-in and the
  database, add the deploy key to GitHub). Your draft games move over with save codes.
- **Audits** in batches (your components, the opponent, scoring and rules, modes and
  campaign): each batch ends with a table of what matched and what was fixed, plus any
  rulings Claude needs from you.
- Nothing goes live without your **Deploy / Not yet**.

## After launch
Use Report a bug in the game menu; reports from your account are investigated right
away. Ask for extras any time: campaign mode, galleries, variants, layout tweaks.

## Tips
- The more complete the TTS mod (all expansions, bot components, boards), the less hand
  work.
- Tell Claude early about promos or a specific printing; component text can differ.
