// The 3D table on a computer: opens, shows every part of the game, plays by click and by drag, answers questions on the
// table, follows the Bot, goes back to 2D. Run after `node build.mjs`. Pictures only when a folder is given:
//   node test/e2e/table3d.cjs [folder]
const { chromium } = require('playwright'); const fs = require('fs'); const { open, pickCrews, answerPick } = require('./lib.cjs');
const out = process.argv[2]; if(out) fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const fails = [];
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if(!c) fails.push(m); };
  const { page: pg, errs } = await open(b, { width: 1440, height: 860 });
  const T = (f, a) => pg.evaluate(([f, a]) => { const r = document.querySelector('.t3-box').__t3[f](...a); return r === undefined ? null : r; }, [f, a || []]);
  const quiet = () => pg.waitForFunction(() => { const t = document.querySelector('.t3-box')?.__t3; return t && !t.busy() && !t.loading(); }, null, { timeout: 60000 });
  const shot = async n => { if(out){ await quiet(); await pg.waitForTimeout(300); await pg.screenshot({ path: `${out}/${n}.png` }); } };
  const st = f => pg.evaluate(new Function('return (' + f + ')(window.__cc.S)'));
  const banner = () => pg.waitForSelector('.tbanner', { state: 'detached', timeout: 8000 }).catch(() => {});
  const clickId = async id => { await quiet(); const p = await T('spot', [id]); await pg.mouse.move(p.x, p.y); await pg.mouse.move(p.x + 1, p.y); await pg.mouse.down(); await pg.mouse.up(); await pg.waitForTimeout(60); };
  const zoomed = () => st('S => S.ui.zoom && S.ui.zoom.uid'); const esc = () => pg.evaluate(() => { const { S, emit } = window.__cc; S.ui.zoom = null; S.ui.view = null; S.ui.board3d = null; emit(); });

  await pickCrews(pg, 'Picard', 'Sela'); await pg.click('text=Start game'); await pg.waitForSelector('.game'); await banner();
  ok(!(await pg.$('.t3-canvas')) && !(await pg.evaluate(() => !!window.__T3D)), 'a game opens on the 2D table and does not load 3D');
  await pg.click('.tb-3d >> text=3D'); await pg.waitForSelector('.t3-canvas'); await quiet();
  const ids = await T('ids'), hand = await st('S => S.G.p.hand');
  ok(hand.every(u => ids.includes('c:' + u)), 'every hand card is on the table');
  ok((await st('S => [...Object.values(S.G.m.slot), ...S.G.m.nz].filter(Boolean)')).every(u => ids.includes('c:' + u)), 'the Market and the Neutral Zone are on the table');
  ok(['z:p:deck', 'z:p:reserve', 'z:m:encounter', 'z:m:incident', 'z:m:sd', 'z:b:supp', 'board:p', 'board:b', 'q:p:research', 'q:b:military', 'strip', 'act0', 'at:p:0', 'acc0', 'acc1'].every(k => ids.includes(k)), 'piles, crew boards with cubes, tokens and the Bot command cards are there');
  const fleet = await st('S => [...S.G.p.fleet, ...S.G.b.fleet].filter(u => !S.G.inst[u].at)'); ok(fleet.length === ids.filter(i => i.startsWith('ship:')).length, 'every ship stands on the table');
  for(const u of fleet){ const a = await T('item', ['ship:' + u]), c = await T('item', ['c:' + u]); ok(a && c && Math.abs(a.x - c.x) < 1 && Math.abs(a.z - c.z) < 3, 'a ship that has not warped stands on its own card'); }
  await shot('1-table');
  // clicks open the same windows as in 2D
  const m0 = await st('S => S.G.m.slot.ship'); await clickId('c:' + m0); ok(await zoomed() === m0, 'a click opens the Market card'); await esc();
  await clickId('z:p:dev'); ok(await st('S => S.ui.view && S.ui.view.title') === 'Your Developments', 'a click opens a pile'); await esc();
  await clickId('board:p'); ok(!!(await pg.$('.t3-board img')), 'a click opens the crew board'); await esc();
  await clickId('c:' + hand[0]); ok(await zoomed() === hand[0], 'a click opens the first hand card'); await esc();
  await quiet(); { const p = await T('spot', ['c:' + m0]); await pg.mouse.move(p.x, p.y); await pg.mouse.move(p.x + 2, p.y + 1); await pg.waitForTimeout(700); ok(!!(await pg.$('.peek')), 'resting on a card shows it large'); await pg.waitForTimeout(500); { const b = await (await pg.$('.peek')).boundingBox(), H = pg.viewportSize().height; ok(b.height > H * .7 && b.y >= 0 && b.y + b.height <= H && (b.x > p.x || b.x + b.width < p.x) && Math.min(Math.abs(b.x - p.x), Math.abs(b.x + b.width - p.x)) < 120, 'the preview is large and opens right beside the card'); } await pg.mouse.move(720, 20); await pg.waitForTimeout(100); ok(!(await pg.$('.peek')), 'the preview closes when the mouse leaves'); }
  for(const [k, v] of [['2', 'Market'], ['3', 'Neutral Zone'], ['4', 'You'], ['5', 'Bot']]){ await pg.keyboard.press(k); await quiet(); ok(await pg.textContent('.t3-views .on') === v, `key ${k} looks at ${v}`); await shot('view-' + v.replace(' ', '')); }
  await pg.keyboard.press('1'); await quiet();
  // a ship that warps stands on its LOCATION, Away Teams lie on it
  await pg.evaluate(() => { const { S, emit } = window.__cc, G = S.G, u = G.p.fleet[0]; if(u) G.inst[u].at = G.m.nz[0]; const w = G.b.fleet[0]; if(w) G.inst[w].at = G.m.nz[0]; G.inst[G.m.nz[0]].at = { p: 3, b: 2 }; G.p.res = { dil: 7, lat: 8, glory: 12 }; G.p.spec = { research: 5, influence: 0, military: 15 }; emit(); });
  await quiet(); const now = await T('ids'); const n0 = await st('S => S.G.m.nz[0]');
  ok(now.includes('ship:' + await st('S => S.G.p.fleet[0]')) && now.filter(i => i.startsWith(`k:${n0}:p`)).length === 3 && now.filter(i => i.startsWith(`k:${n0}:b`)).length === 2, 'the warped ship stands on the LOCATION with the Away Teams of both sides');
  { const loc = await T('item', ['c:' + n0]), z = async id => (await T('item', [id])).z - loc.z; const [a, b] = await st('S => [S.G.p.fleet[0], S.G.b.fleet[0]]');
    const mine = [await z('ship:' + a), await z(`k:${n0}:p0`), await z(`k:${n0}:p2`)], bots = [await z(`k:${n0}:b0`), ...(b ? [await z('ship:' + b)] : [])];
    ok(mine.every(v => v > 0 && v < 4.4) && bots.every(v => v < 0 && v > -4.4), 'your pieces lie on the LOCATION card, on your half, the Bot\'s on its half'); }
  ok(now.filter(i => i.startsWith('r:p:d')).length === 7 && now.filter(i => i.startsWith('r:p:l')).length === 8 && now.filter(i => i.startsWith('r:p:g')).length === 12, 'the supply shows one piece for each Dilithium, Latinum and Glory');
  await shot('2-pieces'); await pg.keyboard.press('3'); await shot('2-nz'); await pg.keyboard.press('1');
  // a LOCATION question is answered on the table, like in 2D
  // the camera goes to the choices on the table and back again; the switch keeps it still
  const seen = async () => { await pg.waitForTimeout(120); await quiet(); return T('view'); }, far = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) + Math.abs(a.d - b.d);
  const v0 = await seen();
  await pg.evaluate(() => { const { S, emit } = window.__cc, G = S.G; G.inst[G.p.hand[0]].k = '15619'; emit(); }); await clickId('c:' + hand[0]); await pg.click('.zoom .zact >> nth=0'); await pg.waitForTimeout(300);
  ok(!!(await pg.$('.prompt.boardpick')), 'the question bar asks to pick on the table'); ok((await seen()).d < v0.d - 20, 'the camera goes to the LOCATIONs to pick');
  await pg.click('text=Follow: on'); ok(far(await seen(), v0) < 1, 'Follow off: back to your own view'); await pg.click('text=Follow: off'); ok((await seen()).d < v0.d - 20, 'Follow on: to the LOCATIONs again'); { const t = await st('S => S.G.fx.prompt.items.map(i => i.uid)'); ok((await T('item', ['c:' + t[0]])).glow != null, 'the LOCATIONs to pick glow'); await shot('3-pick'); const was = await st('S => S.G.fx.answers.length'); await clickId('c:' + t[0]); ok(await st('S => S.G.fx ? S.G.fx.answers.length : 99') > was, 'a click on one answers'); }
  const finish = async (stop = () => false) => { for(let i = 0; i < 80; i++){ const f = await st('S => S.G.fx && S.G.fx.prompt && { kind: S.G.fx.prompt.kind }'); if(!f || await stop()) return; { const b = await pg.$('.botsum .btn'); if(b){ await b.click(); await pg.waitForTimeout(60); } } if(f.kind === 'pick') await answerPick2(); else await pg.click('.prompt .pbtns .btn:not([disabled]) >> nth=0'); await pg.waitForTimeout(40); } };
  const answerPick2 = async () => { if(!(await pg.$('.prompt.boardpick'))) return answerPick(pg); const q = await st('S => ({ min: S.G.fx.prompt.min, max: S.G.fx.prompt.max, items: S.G.fx.prompt.items.map(i => i.uid) })'); for(const u of q.items.slice(0, Math.max(1, q.min))) await clickId('c:' + u); if(q.max > 1){ const c = await pg.$('.prompt.boardpick .pbtns .btn:not(.ghost):not([disabled])'); if(c) await c.click(); } };
  await finish();
  // drag a card from the hand onto the table
  { let done = false; for(const u of await st('S => S.G.p.hand')){ await quiet(); const before = await st('S => JSON.stringify([S.G.p.hand, !!S.G.fx, S.ui.zoom])'); const p = await T('spot', ['c:' + u]);
      await pg.mouse.move(p.x, p.y); await pg.mouse.move(p.x + 1, p.y - 1); await pg.mouse.down(); await pg.mouse.move(p.x + 20, p.y - 60, { steps: 3 }); await pg.mouse.move(560, 420, { steps: 4 }); await pg.mouse.up(); await pg.waitForTimeout(150);
      if(await st('S => JSON.stringify([S.G.p.hand, !!S.G.fx, S.ui.zoom])') !== before){ done = true; break; } }
    ok(done, 'dropping a hand card on the table plays it'); await shot('4-question'); if(await zoomed()) await esc(); await finish(); }
  // the Bot's turn
  await pg.click('.top >> text=End turn'); await pg.waitForTimeout(150); if(await pg.$('.modal >> text=End turn')) await pg.click('.modal >> text=End turn');
  { let held = false, steps = 0; await finish(async () => { steps++; const r = await st('S => S.G.fx.prompt.botStep && !S.G.fx.prompt.done ? S.G.fx.prompt.src : null'); if(r && !held){ held = (await T('item', ['c:' + r]))?.show != null; ok(held, 'the card the Bot reveals is held up'); await pg.waitForTimeout(100); await shot('5-bot'); } return false; }); ok(held, `the Bot played its turn (${steps} questions)`); }
  await pg.waitForTimeout(200); if(await pg.$('.botsum')) await pg.click('.botsum .btn'); await quiet();
  const end = await T('ids'); ok(await st('S => S.G.active') === 'p' && (await st('S => S.G.p.hand')).every(u => end.includes('c:' + u)), 'your next turn starts with the new hand on the table'); ok(end.length < 320, `${end.length} things on the table`); await shot('6-next');
  await pg.click('.tb-3d >> text=2D'); ok(await pg.isVisible('.panel.market') && !(await pg.$('.t3-canvas')), 'back to the 2D table, same game');
  await pg.click('.tb-3d >> text=3D'); await pg.waitForSelector('.t3-canvas'); await quiet(); ok(true, 'and to 3D again');
  await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(300); ok(!(await pg.$('.t3-canvas')) && !(await pg.$('.tb-3d')), 'a phone keeps the 2D table');
  const bad = errs.filter(e => !/Failed to load|ERR_|firebase|Firestore/i.test(e)); ok(!bad.length, 'no errors' + (bad.length ? ': ' + bad.slice(0, 4).join(' | ') : ''));
  await b.close(); console.log(fails.length ? `${fails.length} failed` : 'table3d: all ok'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
