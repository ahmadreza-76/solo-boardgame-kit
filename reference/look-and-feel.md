# Look and feel: themes, logo, layout, motion, sound

The owner wants the app to feel like the board game on a table, not a website.
Reference code: `shared-code/motion.js`, `sound.js`, `Title.jsx`; layout rules in
`ux-layout.md`.

## Process
- Every visible design goes through mockups: 2-3 options as real screenshots (laptop and
  phone, iPad when it differs), picked with a decision card. Build the pick. Keep a
  rollback branch before a big redesign.
- Say plainly whenever a change touches the phone layout; the owner protects a phone
  layout once it works.

## Themes from the game material
- Main rule: every design starts from the colours and art of the game, its rulebook and its
  cards. Before the first mockup, collect a small palette and a list of motifs (borders,
  textures, symbols, heading style) from them, and say in each mockup where its look came from.
- Sample the palette from the box, board and card art; crop textures (wood, felt,
  parchment, stone, the board's terrain, a starfield) from the components; pick display
  fonts that match the rulebook headings (bundle WOFF2 for offline).
- Default set: **Simple**, **Tabletop** (wood + felt, the default), **Rulebook** (the
  rulebook's page style), and a **night/console** theme in the game's own idiom (one
  game used a ship-console look). Drop a theme that doesn't fit the game, and add one
  that does; ask.
- CSS variables under `:root[data-skin="..."]`, set by an inline `<head>` script before
  the app loads (no flash). Picked in Settings and the game menu, saved per device.
- Themes reach every screen: title, page bar, phone dock, sheets, Load text. Run a
  screenshot test of every screen in every theme and look at them.
- Use the game's own icons, track colours and token art (from TTS) everywhere; text that
  names a resource or track shows its icon and colour.
- Team colours: shared areas, you, and the opponent each get one colour.

## Logo and app icon
- Offer 3 options made from the game material: the box cover wordmark cut out cleanly
  (keep its full resolution), a crop of the cover art (characters/leaders, no text) for
  the icon, or an emblem/symbol from the components.
- Icon set: 192, 512, maskable 512 (keep the subject inside the safe circle),
  apple-touch-icon, favicon 32. The title screen uses the wordmark or a drawn
  logo plaque in the theme's fonts.

## Layout (see ux-layout.md for details)
- Laptop: play area centre, side column (opponent + log) full height from ~1000px, full
  cards in the hand, piles in the player area.
- Phone upright and iPad upright: tabs (Board / Opponent / Log), sticky top bar, bottom
  dock. The upright iPad uses the phone layout with bigger components.
- **Phone held sideways** (landscape, height <= ~520px): a compact two-column layout
  (slim top bar, narrower opponent column, smaller cards, whole hand visible, opponent
  steps and questions as a window over the short screen). Keep one phone media query
  string shared by JS and CSS. Check that other sizes don't change by comparing element
  boxes before/after at ~10 viewport sizes.
- Prompts as an answer bar with the choices plus "Look at board" (that toggle belongs to
  the question it was pressed on). Pick targets directly on the board: legal ones glow,
  a tap answers.
- iPhone: the sticky-bar "top blur" under the status bar resisted many fixes; bars that
  start below the status bar with a solid strip behind it were the stable answer.

## Board-game feel
- **Motion** (FLIP): components glide between zones and turn over out of face-down
  piles, also during the opponent's turn (`data-uid` on cards, `data-zone` on piles).
  Turn banners (round, opponent's turn, special phases), the acting side glows, sliding
  track markers, opponent step highlights, final score counts up. A switch in Settings;
  off with `prefers-reduced-motion`.
- **Opponent turn summary** card after its turn (switch to turn off), log grouped by
  round with each side coloured, older rounds folded.
- **Sound** synthesised with Web Audio (no files): card snap, draw slide, shuffle riffle,
  coins, opponent drum, special bells, final fanfare. Switch + volume; on for laptops,
  off on phones until turned on. No vibration (declined).
- Show counters that matter (turns left before a threat, cards left in small decks, the
  doom deck), and warn before the last one.
