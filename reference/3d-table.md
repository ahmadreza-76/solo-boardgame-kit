# The 3D table

What was learned giving both reference apps a 3D table for computers: real cards, boards,
cubes, tokens and standees on a table you can look around. Code to start from:
`shared-code/three/` (its README lists the files). Read this file before building any 3D.

## First: 2D, 3D or both?
Ask this at the very start of a new game (intake Round 1, one decision card), and save the
answer in the game profile.

| Answer | What gets built |
|---|---|
| **Both** (recommended) | One app with a 2D / 3D switch in the game's top bar. Phones, small or short windows and browsers without WebGL 2 always get 2D. This is what both reference apps do. |
| **Only 2D** | Everything in this kit except this file. 3D can be added later without touching the engine. |
| **Only 3D** | Computer only. Say this on the card: the 3D table is not made for phones or touch, so there would be no phone version, and no fallback when 3D can't start. Menus, windows, rules text and the enlarged preview are still ordinary 2D screens. |

With **both**, build 2D first and get it approved, then 3D on top: the engine, prompts, saves,
undo, menus and windows are shared, so 3D is only another way to draw the same state.
With **only 3D**, the engine and app shell still come first; the 3D layout takes the place of
the 2D game screen. Keep a plain list window for every question (see "Choosing on the table").

If the answer includes 3D, collect while extracting components: the real sizes in cm (card,
board, token thickness), front AND back of every piece, transparent cut-outs for tokens and
standees, and the TTS object positions as a first draft of the layout.

## How it is built
- **A view, never a second game.** `Table3D.jsx` has one pure function `layout(G, ui, theme)`
  that returns a flat list of things in cm: `{ id, kind, x, z, ... }`. The engine
  (`table3d.js`) compares it with the last list and animates what appeared, moved, turned or
  left. No game code in the engine, no three.js in the game code.
- **1 unit = 1 cm**, +x right, +y up, +z towards the player. Real sizes make it look right
  without tuning. Cards are 0.05 thick, a little more than real, so piles read as piles.
- **The same thing keeps the same id for life** (`c:<uid>` for cards, `z:<zone>` for piles).
  That is what makes every animation automatic: a changed id is a disappearance.
- Cards carry `uid`, piles carry `zone`, and the app passes `zoneMap(G)` (uid -> zone). With
  that, cards fly out of and into the right pile, and reshuffles show cards crossing.
- **Clicks open the same windows and call the same functions as 2D.** Nothing about the rules
  is written twice.
- `Host.jsx` loads the bundle, creates the scene, passes every new state, and has the camera
  buttons. `cfg` needs `size, views, anim, fan, onHover, onClick, onDrop`; see `demo/demo.jsx`.
- Kinds of thing: card, deck, mat, board, token, cut (cardboard cut along the picture's
  outline), stand (standee in a plastic foot), cube, crystal, bar, die, text. A new kind is a
  few lines in `build()`; make it generic and copy it back to this kit.
- three.js goes in **a bundle of its own**, loaded only when 3D opens (about 620 KB). People who
  play in 2D or on a phone never download it on opening the app.
- If 3D can't start or the graphics card resets, go back to 2D with a message (`onFail`).

## The layout on the table
- **Follow the rulebook's setup picture**, including which pile lies where and what is tucked
  under what. The owner knows the physical table; a clever layout of our own had to be redone.
  Write down every difference from the rulebook and ask before building it.
- Your area nearest to you, the opponent's across the table, shared cards between them. The
  opponent's things never lie in or south of the shared area, even if lining them up would
  save room.
- **Shared places have sides:** on a card or space both players use, your pieces lie on your
  half and the opponent's on its half. Pieces lie ON the card, not beside it. A piece that is
  not in play yet stands on its own card.
- Only put things on the table that the physical game has there.
- A mat per area in the team colour. A row closes up when it is full instead of growing off
  the table. Test the fullest state, not only the start.
- Names and counts under piles; or, when the board already shows what each pile is, no name
  and the count on mouse-over (`data.tip`).
- Small fixed untidiness (`wob()`): a few degrees and millimetres, from the index, never random
  per redraw.

## Pictures and light
- **Card pictures at full quality, always.** No smaller versions for 3D.
- **Lamps must not touch printed things.** With normal 3D materials cards looked washed out and
  too bright. The `PRINT` material shows the picture's own colours and lets only shadows darken
  it. Use lit materials for wood, felt, metal, plastic and cubes only.
- Max anisotropy plus a slight negative mip bias keeps small print crisp. sRGB on every texture.
- Rulebook scans of tokens are far too small (~28 px). Redraw simple tokens on a canvas
  (`paint(name)`), or use the TTS art when it is large enough.
- **Numbers must be readable from the normal view.** Where many tokens lie on a card, add one
  number plate rather than relying on counting.
- Rooms around the table (`room.js`), one per theme: scenery only, it can't be clicked and never
  lights or covers the cards. A theme may stay plain. The rooms in the kit fit the two reference
  games: make new ones from the new game's own world, colours and art.

## Seeing cards large
- Hand: held in front of the camera, not on the table. A card under the mouse grows, and the
  **whole** enlarged card must stay inside the window; so place the hand high enough.
- Enlarged preview: right beside the card, as large as the window allows, above it for hand
  cards (`preview.js`). A small preview in a fixed corner makes people search the screen. Use the
  same placement in 2D.
- **The card being played is held up large, but it must get out of the way** the moment a
  question asks for something on the table (small, to the side, or gone).
- A board opened large must show the pieces on it (cubes, marked tiles), not just the picture,
  and next to it whatever 2D shows there: goals, what is still missing, the claim button.

## Choosing on the table
The rule both apps follow (`pick3d.js`, `TableAsk.example.jsx`):
1. When **every** option is visible on the table, don't open a window. Show the question in a
   panel at the top, make the options glow and pulse, and bring the camera to them.
2. When **any** option is not visible (in a discard pile, a deck, or only words), open the
   normal window with **all** options. Never split one question over both.
3. The panel always has "Show as list", which opens the window, plus None / Confirm / Step back /
   Cancel like in 2D, and buttons for the few options that are not things (`other`).
4. One choice is made by the click; several are ticked and confirmed.
5. So the table can offer it, a prompt option must name its card (`u`) or its pile (`at`). Give
   new effects one from the start.

## Showing what matters
- Everything 2D points out needs a 3D form too: go through the 2D screen item by item. Missed at
  first: unused once-per-turn abilities (a badge on the card), a goal that can be claimed (gold
  glow, star, tooltip), the opponent's matched row, warnings on nearly empty piles.
- The opponent's turn: hold up its card, show the matched row **beside that card** with the part
  that applies highlighted, then light up what it changes. Not in a bar at the bottom.
- A bar above the table has the numbers that must always be readable, and the log can be hidden.

## The camera
- Named views on buttons and keys 1 to 5; drag to move, right-drag to turn, wheel to zoom.
- **Follow** (on by default, its switch right beside the view buttons): goes to what matters now
  and back to the player's own view afterwards. It moves only when the thing isn't already in
  plain sight, and the player's own camera move always wins until that moment is over.
- Things too far apart for one picture: show the main one, or the whole table when all are needed.
- Leave the parts of the picture free that a panel or a held-up card covers (`area`, `clear`).

## Animation
- Everything animates by itself from the difference between two lists. Extras are flags on the
  thing: `fx` (light trail, beam), `from`, `flip`, `pulse`, and `roll` on a die.
- A small piece that vanishes here and one with the same look that appears there are paired, so it
  glides. Paid resources go to a bank spot at the table's edge.
- Cards take about half a second; cards in a group start 55 to 75 ms apart. A pile shows its new
  top only when the card has landed.
- Follow the animation switch and `prefers-reduced-motion`: then everything jumps into place.

## Speed
- Draw only when something changed (`dirty`), not 60 times a second; shadows only when something
  moved. Flames and stars run slowly, only while the window has focus, and stop on a slow computer.
- Share shapes and materials by key; free pictures that were not used for a while; dispose all of
  it when 3D closes.
- About 320 things on the table was fine on the owner's computer.

## Offline and updates (a real bug)
The page is fetched fresh, but its 3D bundle came from the **old offline copy** until the update
had been saved, so a new page ran the old table. Fix: put a hash of the content in the file name
(`t3d.<hash>.js`), give that name to the page at build time (`__T3D_FILE__`), and keep a plain
`t3d.js` on the site for pages that are still open, outside the offline list.
`update3d.example.cjs` replays such an update: run it when touching the build or service worker.
Very large boards (10 MB) are cached when first opened, not downloaded up front.

## Traps
- `false != null` is true: a "can be picked" value must be null when absent, or every click
  becomes a pick.
- `Host.jsx` always calls `cfg.anim` and `cfg.fan`; leaving one out breaks hover and hand.
- Flipping by swapping the picture doesn't animate. Use `down` (or `flip` for a new tile).
- The back of a sheet of tiles is seen from behind: left and right swap when cutting from it.
- The print material patches three.js shader parts and throws if they changed: run the smoke test
  after every three.js upgrade.
- When two apps share the engine, keep `src/three/` and `preview.js` identical and copy fixes over.

## Testing
- Headless browsers draw without a graphics card: start Chromium with
  `--use-angle=swiftshader --enable-unsafe-swiftshader`. It is slow and says **nothing about
  smoothness**; ask the owner how it runs.
- `.t3-box.__t3` gives `ids()`, `item(id)`, `spot(id)` (where to click), `view()`, `busy()` and
  `loading()`. Wait until it isn't busy or loading before each click.
- Check rules of the layout by position (your pieces on your half), not by comparing pictures.
  Then look at screenshots yourself: every view, theme, and a full late-game table.
- Long tests: split them into halves that run side by side (at most one per few cores).
- To film an animation, pause Playwright's clock and use `fastForward`; `runFor` draws every frame.
- Check that a phone still gets the unchanged 2D layout and never loads the 3D bundle.

## Order of work
1. Mats, piles, cards, hand and the camera views, laid out from the rulebook picture.
2. Clicks, drag to play, previews; the same windows as 2D.
3. Pieces on cards and boards, resources, number plates.
4. The opponent's turn and the follow camera.
5. Choosing on the table.
6. Themes and rooms, then the pass over everything 2D points out.
Ask the owner to play after steps 2 and 5: most lessons above came from playing, not from tests.

What the owner declined in both games: dragging more things than hand cards, and keeping the
opponent's changes outlined after its turn. Offer such extras, don't build them unasked.
