// The last 10 undo steps survive a reload (this device only).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../dist-offline');
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0].split('#')[0])); if(f.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, d) => { if(e){ r.writeHead(404); r.end(); return; } r.writeHead(200); r.end(d); }); }).listen(8773);
const fails = []; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if(!c) fails.push(m); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const pg = await b.newPage({ viewport: { width: 1360, height: 900 } }); pg.on('pageerror', e => errs.push(e.message));
  const st = () => pg.evaluate(() => { const G = window.__imp.S.G; return { mat: G.p.res.mat, tt: G.turnType, undo: window.__imp.S.undo.length }; });
  await pg.goto('http://localhost:8773/#home'); await pg.waitForTimeout(400);
  await pg.click('text=Start game'); await pg.waitForTimeout(400);
  await pg.click('footer >> text=Activate'); await pg.waitForTimeout(200);
  for(let i = 0; i < 12; i++){
    await pg.click('.playerarea [aria-label="Add Materials"]'); await pg.waitForTimeout(80);
    if(i === 0){ await pg.click('.confirmbox .switch input'); }
    if(await pg.$('.confirmbox')) await pg.click('.confirmbox .btn.primary');
    await pg.waitForTimeout(80);
  }
  const s0 = await st(); console.log('before reload', s0);
  await pg.reload(); await pg.waitForTimeout(500);
  await pg.click('text=/Continue: /'); await pg.waitForTimeout(400);
  const s1 = await st(); console.log('after reload', s1);
  ok(s1.mat === s0.mat && s1.undo === 10, 'after a reload the last 10 steps can be undone');
  ok(!(await pg.$eval('.topbar >> text=Undo', e => e.disabled)), 'Undo button is enabled');
  await pg.click('.topbar >> text=Undo'); await pg.waitForTimeout(150);
  ok((await st()).mat === s0.mat - 1, 'undo goes back one step');
  for(let i = 0; i < 9; i++){ await pg.click('.topbar >> text=Undo'); await pg.waitForTimeout(80); }
  const s2 = await st(); ok(s2.mat === s0.mat - 10 && s2.undo === 0, 'ten steps back, then nothing more: ' + JSON.stringify(s2));
  // undone position is saved; a reload keeps it and its (now empty) undo list
  await pg.reload(); await pg.waitForTimeout(500); await pg.click('text=/Continue: /'); await pg.waitForTimeout(400);
  const s3 = await st(); ok(s3.mat === s2.mat && s3.undo === 0, 'undone position kept after reload');
  // ending the turn: one Undo from the bot turn goes straight back to clean-up
  await pg.click('footer >> text=Clean-up'); await pg.waitForTimeout(150);
  if(await pg.$('footer >> text=Skip')) { await pg.click('footer >> text=Skip'); await pg.waitForTimeout(150); }
  const cu = await pg.evaluate(() => JSON.stringify({ phase: window.__imp.S.G.phase, step: window.__imp.S.G.cu && window.__imp.S.G.cu.step }));
  await pg.click('footer >> text=/Discard .* end turn/'); await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => window.__imp.S.G.phase === 'bot'), 'bot turn started');
  await pg.click('.topbar >> text=Undo'); await pg.waitForTimeout(200);
  const back = await pg.evaluate(() => JSON.stringify({ phase: window.__imp.S.G.phase, step: window.__imp.S.G.cu && window.__imp.S.G.cu.step }));
  ok(back === cu, 'one Undo returns to clean-up: ' + back + ' (expected ' + cu + ')');
  const keys = await pg.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('imperium-undo')));
  console.log('undo keys', keys);
  console.log(errs.join('\n') || 'no errors'); console.log(fails.length ? fails.length + ' FAILED' : 'all passed');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
