// Plays the demo in a real browser: node demo/smoke.cjs <built folder> [picture.png]. Needs Playwright.
// The same helpers (T, quiet, clickId) work in an app, on .t3-box.__t3.
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2]), pic = process.argv[3];
const srv = http.createServer((q, r) => { const f = path.join(root, q.url === '/' || q.url[1] === '?' ? 'index.html' : path.basename(q.url)); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(d); }); }).listen(0);
(async () => {
  // no graphics card on a test machine: software drawing, so it is slow. Never judge smoothness by it
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const fails = [], errs = [];
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if(!c) fails.push(m); };
  const pg = await b.newPage({ viewport: { width: 1280, height: 760 } }); pg.on('pageerror', e => errs.push(e.message)); await pg.goto(`http://localhost:${srv.address().port}/`);
  const T = (f, ...a) => pg.evaluate(([f, a]) => document.querySelector('.t3-box').__t3[f](...a) ?? null, [f, a]);
  const quiet = () => pg.waitForFunction(() => { const t = document.querySelector('.t3-box')?.__t3; return t && t.ids().length && !t.busy() && !t.loading(); }, null, { timeout: 60000 });
  const st = f => pg.evaluate(new Function(`return (${f})(window.__demo)`));
  const clickId = async id => { await quiet(); const p = await T('spot', id); await pg.mouse.move(p.x, p.y); await pg.mouse.move(p.x + 1, p.y); await pg.mouse.down(); await pg.mouse.up(); await pg.waitForTimeout(80); };
  await quiet(); const hand = await st('S => S.G.p.hand'), ids = await T('ids');
  ok(hand.every(u => ids.includes('c:' + u)) && ['z:p:deck', 'cube', 'track', 'coin0', 'mat:you'].every(i => ids.includes(i)), 'cards, piles, board, cube and tokens are on the table');
  await clickId('z:p:deck'); ok((await st('S => S.G.p.hand.length')) === 6, 'a click on the deck draws a card'); await clickId('c:' + hand[0]); ok((await st('S => S.log')).includes('c:' + hand[0]), 'a click on a hand card reports that card');
  { await quiet(); const p = await T('spot', 'c:' + hand[1]); await pg.mouse.move(p.x, p.y); await pg.mouse.move(p.x + 1, p.y); await pg.mouse.down(); await pg.mouse.move(p.x + 10, p.y - 60, { steps: 3 }); await pg.mouse.move(640, 330, { steps: 4 }); await pg.mouse.up(); await quiet();
    ok((await st('S => S.G.p.play')).includes(hand[1]) && (await T('item', 'cube')).x > 5, 'dragging a card to the table plays it and moves the cube'); }
  const v0 = await T('view'); await pg.click('text=Take a card'); await pg.waitForTimeout(100); await quiet(); const v1 = await T('view');
  ok(v1.d < v0.d - 5, 'a question brings the camera to the market'); if(pic) await pg.screenshot({ path: pic });
  const u = await st('S => S.G.ask.cards[1]'); await clickId('c:' + u); await pg.waitForTimeout(100); await quiet(); ok((await st('S => S.G.p.discard')).includes(u) && !(await T('ids')).includes('c:' + u), 'clicking a glowing card takes it: it flies to the discard pile');
  ok(Math.abs((await T('view')).d - v0.d) < 1, 'and the camera goes back to your view');
  ok(!errs.length && !(await pg.evaluate(() => document.body.dataset.fail)), 'no errors ' + errs.join(' | '));
  await b.close(); srv.close(); console.log(fails.length ? fails.length + ' failed' : 'demo: all ok'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
