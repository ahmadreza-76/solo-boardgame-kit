# BoardGameGeek (BGG MCP): rulings, FAQ threads and game facts

The BGG MCP server (github.com/kkjdaniel/bgg-mcp) lets Claude read BoardGameGeek:
game details and expansions, the rules forum, full forum threads, and collections. Use
it in every new game. Results link back to BGG; link the pages you rely on.

## What to use it for
- **Intake**: `bgg-search` / `bgg-details` to confirm the game, its BGG id, every
  expansion and promo, player counts and complexity. If the owner gives a BGG username,
  `bgg-collection` shows which boxes they own (still confirm with them).
- **Rules study and audits**: for every open question (two readings of a component, a
  case the books don't cover, a solo-opponent edge case), run `bgg-rules` with the game
  and the question, then `bgg-thread-details` on the best threads. Prefer answers by the
  designer or publisher (often marked as such or linked from the official FAQ). Record
  the thread link and who answered in `docs/rules-notes.md`.
  [Captain's Chair example: a designer's BGG ruling decided that options which would do
  nothing stay playable with a warning.]
- Look for community setup guides, errata lists and FAQ compilations in the game's
  files and forums, and offer them to the owner as resources.
- A designer/publisher ruling counts as official (place it with errata/FAQ in the
  precedence order unless the owner says otherwise). Other users' answers are only
  evidence: still ask the owner when it matters, and show them the thread.
- Never copy long forum or rules text into the public kit; keep links and short
  paraphrases in the private app repo.

## Is it connected?
The tools appear with names containing `BGG_MCP` or `bgg-` (for example
`bgg-search`, `bgg-rules`); in a cloud session they may come through the owner's
connected computer (e.g. `mcp__remote-devices__BGG_MCP__bgg-search`) and may be
deferred (search the tool list for "bgg" first). Check at the start of the intake with
one `bgg-search` for the game.

If they are missing, do not stop the intake: carry on without it and guide the owner
once, in plain steps:
1. **Get a BGG API key**: sign in on boardgamegeek.com and request one at
   https://boardgamegeek.com/applications (most BGG MCP tools need it).
2. **Install the server** (recommended way, Windows/macOS): download `bgg-mcp.mcpb` from
   https://github.com/kkjdaniel/bgg-mcp/releases/latest and double-click it; the Claude
   desktop app opens an install dialog asking for the API key and (optionally) the BGG
   username. Settings later: Claude desktop > Settings > Extensions > BGG MCP.
   Alternatives in the project's README: Smithery, Docker, or a manual Go build.
3. **Make it reachable from the project**: keep the Claude desktop app running, and
   connect that computer to the project/thread when Claude asks (in a cloud session the
   local extension is only reachable while the computer is connected). If the host
   offers a connector directory, check it for a BGG connector too.
4. Claude re-checks with one `bgg-search`. If it still fails, say what failed (missing
   key, computer not connected, extension disabled) and continue without BGG; never ask
   the owner to paste the API key in the chat.

Read the current README before guiding the owner (install steps change):
https://github.com/kkjdaniel/bgg-mcp
