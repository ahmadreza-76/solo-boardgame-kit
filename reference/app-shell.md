# App shell: title, menus, load, history, game menu

The same shell was built for both reference apps and the owner liked it; start from it
and rename things in the game's own words (campaign = "Campaign", "Five-Year Mission",
"Saga"...). Reference code: `shared-code/Title.jsx`, `Load.jsx`, `Manual.jsx`,
`BugReport.jsx`, `Auth.jsx`.

## Title screen
- Art from the game: a fan of key cards (faction/leader/captain cards) dealt on the
  table, the logo/wordmark, then the menu.
- **Continue** (the most recent ongoing game, or "Continue campaign" when a campaign
  waiting for its next game is newer), **New game**, **New campaign** (always a fresh
  setup), **Load**.
- Links: History, gallery (factions/characters/crews), Rules, Settings.
- "Log in to sync between devices" while signed out.

## Load sheet
- Tabs: **Games** (ongoing single games only; campaign games never here) and
  **Campaigns** (each row opens its campaign sheet: record, awards taken, games so far,
  one next-step button, abandon). Tabs greyed out when empty. Delete with a "Sure?" step.

## History
- Finished games and finished campaigns tabs. Each row opens the score breakdown
  (component by component). Games ended by a special condition are tagged (e.g. lost to
  the doom deck). Abandoned campaigns show as Abandoned.

## Page bar and navigation
- Bar: Play (red dot when anything is in progress) · gallery · History · Settings. On
  phones it is a bottom dock, only outside a game (the game keeps its space).
- Back button = chevron + "Menu" pill (icon only inside a game). Themes apply to every
  screen, not only the game.

## New game page ("Briefing" design, chosen in both apps)
- Tabs: Single game / Practice / Campaign.
- A versus banner (you vs the opponent, both sides' art); tap a side to choose its
  faction in a sheet (bottom sheet on phones) with filters (box, complexity) and Random
  within the filters; Guide buttons open the faction page and Back returns with the
  choices kept.
- One row per setting (difficulty with a table comparing all levels, boxes, variants,
  board side...) opening a sheet; switches for optional modules; sticky Start. Fits one
  phone screen.

## Inside a game: the game menu
Save and exit to menu · Rules · Settings (theme, sound, animations, summary) · Copy save
code · **Manual adjustments** · **Report a bug** · Abandon/Leave.

## Manual adjustments (safety net only)
- Only in the game menu, never as +/- buttons on the board. Tabs like Resources / Cards
  / More. No confirm; each change is logged "Manual: ..." and fires no reactions.
- Offer only changes that make sense by the rules (e.g. a card can only be placed under
  a card that stayed in play; never from the market or a deck).
- A manual change during a prompt is kept when the effect is rebuilt (patches).

## End of game
Final score window counts up the first time, with a component-by-component breakdown
for both sides. Buttons: Look at the board · View in History · Back to menu · Play again.

## Rules, glossary and gallery
- Transcribe the rulebook's keyword/glossary section into data; every keyword in
  component text, opponent rows, prompts, the log and gallery pages is tappable and opens
  its entry (a sheet that can stack: keyword -> component -> keyword). A Rules page
  lists them all. Same for traits/tags when the game has them.
- Gallery: art cards with filters, a page per faction/character (prev/next, rules text,
  all its components, both sides of two-sided components), Play as / Face the opponent
  buttons that preset New game.
- Component window: full image + text + details, prev/next with buttons and arrow keys.
