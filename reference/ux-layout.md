# UI/UX layout notes (from the Imperium solo app)

Imperium is card-driven: hand, market and card piles below are card-specific. The
breakpoints, side column, phone tabs, prompts, previews and long-press fixes apply to
every game; for board/map games see SKILL.md Phase 5 "Board and map games".

Screenshots of every approved design are in the Imperium project's files under designs/:
- game-style/: the three theme mockups (A tabletop, B rulebook stone, C campaign night) and screens per device
- new-look/: the built redesign on laptop and phone
- laptop-layout/final/: approved laptop 1440/1920, iPad landscape and portrait
- laptop-hand/: hand with no panel, hover card
- turn-tokens/: actions/exhaust tokens (option B "in the banner" was chosen)
- nation-picker/ and nations-page/: picker (C "versus") and gallery (B) designs with their mock.html sources

## Breakpoints
- Phone layout: `(max-width:760px), (max-width:1023px) and (orientation:portrait)`.
  An upright iPad gets the phone layout with bigger cards (`--cw` bumped).
- Laptop/landscape tablet: above that. Side column (bot + log) from 1000px.
- Hover effects only under `(hover:hover) and (pointer:fine)`.

## Game screen, laptop / iPad landscape
- Top bar: brand, round, phase pill, final-round marker, menu.
- Centre: market/commons on top, player area (banner with resources + turn tokens, play
  area sorted by type, piles inside the player area).
- Side column: bot state card + bot resources, then the log; runs full height behind the hand.
- Hand: fan of full cards along the bottom, no panel; scaled to viewport (useViewport);
  hovered card re-laid-out ~1.2x (sharp, not transform-scaled); hand-size badge with −/+.
- Bottom action bar: turn actions (Imperium: Activate / Innovate / Revolt), End turn, Undo.
- Bot turn: an opaque bottom panel shows the bot's revealed card and its matched row,
  steps highlighted on the board.

## Phone
- Board / Bot / Log tabs; market also on the Bot tab.
- Turn tokens on their own row under resources.
- Hand in a dock; tap = preview, long-press = preview on touch, drag to board = play.
- The owner called the phone layout "almost perfect": treat it as the baseline for the next game.

## Card rendering
- One `<img>` per card from the full-size WebP; size with `--cw` per area.
- Tilted fan cards look slightly soft; offer a Settings toggle "Fan the cards in your hand".
- Small board cards can't be as crisp as the preview: that's physics (pixels), not files.

## Prompts and log
- Every engine prompt = an answer bar with options + "Look at board".
- Bot rows show which "if unable" branch ran and why.
- Card names in the log open the card.

## Card preview (Card.jsx zoomHandlers + CardZoom)
- Mouse: 280 ms hover, only after real mouse movement in the last 500 ms; preview on the
  far side of the screen; closes on leave, scroll, pointerdown, hidden tab.
- Touch: 420 ms long-press, cancelled by > 10px movement; centred preview; closes when the
  finger lifts anywhere; the click after a long-press is swallowed (capture listener, 900 ms).
- Block the phone's native image menu: cards as background-image divs (or img with
  draggable=false + pointer-events:none), `.card{-webkit-touch-callout:none;
  -webkit-user-select:none;user-select:none;-webkit-user-drag:none}`, preventDefault on
  contextmenu for touch. Test with a Playwright touch context.
