# 3D table code (snapshot 2026-12-30)

Read `../../3d-table.md` first. Needs `three` (built with 0.188), `preact` and `esbuild`.

| File | Use | What it is |
|---|---|---|
| table3d.js | as it is | the engine: pieces, light, camera, animation, mouse. The list of kinds and fields is at its top |
| Host.jsx | as it is | puts the table on the page: loads the bundle, camera buttons, Follow switch, tooltip |
| entry.js | as it is | entry point of the separate bundle |
| room.js | extend | surroundings per theme (study, camp, hall, lounge, bridge, briefing) |
| preview.js | as it is | where the enlarged card goes, for 2D and 3D |
| table3d.css | adapt | the `t3-` styles; needs `--line --line2 --panel --accent --display` |
| pick3d.js | adapt | decides whether a question is answered on the table or in a window |
| TableAsk.example.jsx | adapt | the question panel over the table |
| Table3D.example.jsx | example | a full game's layout, themes, painted art, camera focus and handlers (Captain's Chair) |
| table3d.example.cjs | example | that game's browser test |
| update3d.example.cjs | example | replays an app update with an old offline copy (Imperium) |
| demo/ | start here | a tiny made-up game on the table, with its build and smoke test |

In an app, `table3d.js`, `Host.jsx`, `entry.js` and `room.js` go in `src/three/`, the rest in
`src/ui/`. The example files import from their own app and don't run here.

Try it (in a copy, so nothing is installed in the kit):

```
npm i preact three esbuild playwright
node demo/build.mjs /tmp/out
node demo/smoke.cjs /tmp/out picture.png
```
