// Stand-alone app with Firebase sync, against the local Firebase emulators.
// run: cd test/emu && npx firebase emulators:exec --project demo-imperium --only auth,firestore "node ../fbsync.cjs"
// (build first: OFF_DIR=dist-fbtest FIREBASE_CONFIG_FILE=test/emu/config.json node build.mjs)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../dist-fbtest');
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.webmanifest':'application/manifest+json', '.webp':'image/webp', '.png':'image/png' };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0].split('#')[0])); if(f.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, d) => { if(e){ r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(8773);
const URL = 'http://localhost:8773/';
const EMAIL = 'player@example.com', PW = 'secret-pass-1';
const fails = []; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if(!c) fails.push(m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(pg, fn, arg, ms = 15000){ try { await pg.waitForFunction(fn, arg, { timeout: ms }); return true; } catch(e){ return false; } }
(async () => {
  // account in the auth emulator
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key', { method:'POST', headers:{ 'content-type':'application/json' }, body: JSON.stringify({ email: EMAIL, password: PW, returnSecureToken: true }) });
  ok(res.ok, 'test account created');
  const b = await chromium.launch(); const errs = [];
  async function device(name, vp){
    const ctx = await b.newContext({ viewport: vp || { width:1280, height:900 } }); const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(name + ': ' + e.message));
    await pg.goto(URL + '#games'); await waitFor(pg, () => localStorage.getItem('imperium-offline-ready'), null, 60000);
    return pg;
  }
  const signIn = async pg => { await pg.fill('.signin input[type=email]', EMAIL); await pg.fill('.signin input[type=password]', 'wrong'); await pg.click('.signin .btn.primary');
    await waitFor(pg, () => document.querySelector('.signin .note')); const msg = await pg.textContent('.signin .note').catch(() => '');
    await pg.fill('.signin input[type=password]', PW); await pg.click('.signin .btn.primary');
    return [msg, await waitFor(pg, () => document.querySelector('.sync.s-ok'))]; };
  const games = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('imperium-index-v3') || '{}'));
  const ongoing = async pg => Object.values(await games(pg)).filter(m => !m.deleted && m.status === 'ongoing');

  const A = await device('A');
  ok(await A.$('.signin'), 'sign-in form shown when signed out');
  ok(await A.$('.sync.s-off'), 'status: saved on this device only');
  // a game played before signing in is uploaded once you sign in
  await A.click('nav >> text=New game'); await A.click('.npick.you .med:has-text("Romans")'); await A.click('.npick.bot .med:has-text("Celts")');
  await A.click('text=Start game'); await A.click('footer >> text=Activate'); await sleep(300);
  const g1 = await A.evaluate(() => window.__imp.S.G.gid);
  await A.click('.topbar .brand'); await A.click('nav >> text=Games');
  const [bad, signed] = await signIn(A);
  ok(/Wrong email or password/.test(bad), 'wrong password message: ' + bad);
  ok(signed, 'signed in and synced');
  ok(/player@example.com/.test(await A.textContent('.acct')), 'shows the signed-in email');

  const B = await device('B', { width:390, height:844 });
  await signIn(B);
  ok(await waitFor(B, id => JSON.parse(localStorage.getItem('imperium-index-v3') || '{}')[id], g1), 'device B received the game played on A before sign-in');
  ok(await waitFor(B, () => document.querySelectorAll('.gcard').length === 1), 'B lists it');

  // B moves first in g1 (online)
  await B.click('.gcard >> text=Continue'); await waitFor(B, () => window.__imp.S.G);
  await B.click('footer >> text=Clean-up ▸').catch(() => {}); await sleep(200);
  const bPhase = await B.evaluate(() => window.__imp.S.G.phase);
  await sleep(2500);

  // A goes offline: reloads (app comes from the device), plays g1 further and starts g2
  await A.context().setOffline(true);
  await A.reload(); await sleep(1500);
  ok(await A.$('.gcard'), 'offline reload still shows the games');
  await A.click('.gcard >> text=Continue'); await waitFor(A, () => window.__imp.S.G);
  await A.click('footer >> text=Clean-up ▸').catch(() => {}); await sleep(200);
  await A.click('footer >> text=Discard & draw · end turn').catch(() => {}); await sleep(500);
  const aRound = await A.evaluate(() => [window.__imp.S.G.phase, window.__imp.S.G.round, window.__imp.S.G.log.length]);
  await A.click('.topbar .brand'); await A.click('.npick.bot .med:has-text("Persians")'); await A.click('.npick.you .med:has-text("Greeks")');
  await A.click('text=Start game'); await sleep(300);
  const g2 = await A.evaluate(() => window.__imp.S.G.gid);
  await A.click('.topbar .brand'); await A.click('nav >> text=Games'); await sleep(300);
  ok(await A.$('.sync.s-warn'), 'status shows offline: ' + (await A.textContent('.sync')));
  await A.screenshot({ path: '/tmp/fb-offline.png' });

  // meanwhile B (online) plays another move in g1, then A comes back online later: A's copy is newer
  // back online: A's offline work uploads; g2 appears on B; g1 takes A's newer version
  await A.context().setOffline(false);
  ok(await waitFor(A, () => document.querySelector('.sync.s-ok'), null, 20000), 'A back online and synced');
  ok(await waitFor(B, id => JSON.parse(localStorage.getItem('imperium-index-v3') || '{}')[id], g2, 20000), 'game started offline on A reached B');
  const bLog = await B.evaluate(() => window.__imp.S.G && window.__imp.S.G.log.length);
  ok(bLog === aRound[2], `B's open game took A's newer version (log ${bLog} vs ${aRound[2]}; B had phase ${bPhase})`);
  ok((await ongoing(B)).length === 2, 'B has both ongoing games');

  // same game changed on both while apart: the newest wins
  await B.context().setOffline(true);
  await B.evaluate(() => { window.__imp.S.G.round = 7; window.__imp.persist(); });     // older change
  await sleep(1500);
  await A.click('.gcard:has-text("Romans") >> text=Continue'); await waitFor(A, () => window.__imp.S.G);
  await A.evaluate(() => { window.__imp.S.G.round = 9; window.__imp.persist(); });     // newer change, online
  await sleep(2500);
  await B.context().setOffline(false);
  ok(await waitFor(B, id => (JSON.parse(localStorage.getItem('imperium-index-v3'))[id] || {}).round === 9, g1, 20000), 'conflict in one game: newest (round 9) kept on B');
  ok(await waitFor(A, id => (JSON.parse(localStorage.getItem('imperium-index-v3'))[id] || {}).round === 9, g1, 5000), '... and on A');

  // campaigns sync too: created on A, its next game started on B, A then offers to continue it
  await A.click('.topbar .brand').catch(() => {});
  await A.evaluate(() => { const { S, emit } = window.__imp; S.G = null; S.ui.setup = { mode:'campaign' }; S.ui.screen = 'home'; emit(); });
  await A.click('.npick.you .med:has-text("Celts")'); await A.click('text=Start campaign'); await sleep(300);
  const cid = await A.evaluate(() => Object.values(JSON.parse(localStorage.getItem('imperium-index-v3'))).find(m => m.type === 'campaign').id);
  ok(await waitFor(B, id => JSON.parse(localStorage.getItem('imperium-index-v3') || '{}')[id], cid, 20000), 'campaign created on A reached B');
  await B.evaluate(() => { const { S, emit } = window.__imp; S.G = null; S.ui.screen = 'games'; emit(); }); await sleep(300);
  await B.click('.ccard >> text=Play game 1'); await B.click('.npick.bot .med:has-text("Romans")'); await B.click('text=Start game 1 vs Romans'); await sleep(300);
  ok(await waitFor(A, id => (JSON.parse(localStorage.getItem('imperium-index-v3'))[id].games || []).length === 1, cid, 20000), 'game 1 started on B shows in the campaign on A');
  await A.evaluate(() => { const { S, emit } = window.__imp; S.G = null; S.ui.screen = 'games'; emit(); }); await sleep(300);
  ok(await waitFor(A, () => { const c = document.querySelector('.ccard'); return !!c && /Continue game 1 vs Romans/.test(c.textContent); }, null, 15000), 'A offers to continue that campaign game');

  // a finished game (score lines per card) syncs; so does a record saved in the older score format (arrays in arrays)
  await A.evaluate(() => { const ix = JSON.parse(localStorage.getItem('imperium-index-v3'));
    const old = Object.values(ix).find(m => m.status === 'ongoing' && !m.campaign); old.status = 'finished'; old.updatedAt = Date.now() + 5000;
    old.result = { winner:'player', collapse:false, player:{ total:70, cats:[], lines:[['Rome','history',5,'']] }, bot:{ total:60, cats:[], lines:[] } };
    localStorage.setItem('imperium-index-v3', JSON.stringify(ix)); window.__oldId = old.id; });
  const oldId = await A.evaluate(() => window.__oldId);
  await A.reload(); await sleep(1500);
  ok(await waitFor(B, id => (JSON.parse(localStorage.getItem('imperium-index-v3'))[id] || {}).status === 'finished', oldId, 20000), 'finished game in the older score format reached B');

  // sign out: games stay on the device
  await A.click('.topbar .brand').catch(() => {}); await A.click('nav >> text=Games'); await A.click('text=Sign out'); await sleep(500);
  ok(await A.$('.signin') && (await A.$$('.glist .gcard:not(.ccard)')).length === 2, 'signed out: games stay on the device');
  await B.screenshot({ path: '/tmp/fb-mobile.png', fullPage: true });
  console.log(errs.filter(e => !/offline|network/i.test(e)).join('\n') || 'no errors');
  console.log(fails.length ? fails.length + ' FAILED' : 'all passed');
  await b.close(); srv.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
