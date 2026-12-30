// After an update the 3D table must come from the same version as the page, not from the offline copy of the version before.
// node test/update3d.cjs <old site folder> <new site folder>   (each a dist-offline build)
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const [OLD, NEW] = process.argv.slice(2), PORT = +process.env.PORT || 8797; let root = OLD; const got = [];
const MT = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f += 'index.html'; if(/t3d/.test(f) && root === NEW) got.push(f);
  fs.readFile(path.join(root, f), (e, d) => { if(e){ r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MT[path.extname(f)] || '', 'cache-control': 'no-cache' }); r.end(d); }); }).listen(PORT);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), ctx = await b.newContext({ viewport: { width: 1440, height: 860 } });
  await ctx.addInitScript(() => localStorage.setItem('my-game-prefs', JSON.stringify({ view3d: true, skin: 'table' })));
  let p = await ctx.newPage(); await p.goto(`http://localhost:${PORT}/`);
  await p.waitForFunction(() => localStorage.getItem('my-game-offline-ready'), null, { timeout: 45000 });
  await p.close(); root = NEW; p = await ctx.newPage(); await p.goto(`http://localhost:${PORT}/`);
  // what the page asks for the moment it opens the 3D table, while the update is still being saved
  const used = await p.evaluate(() => new Promise(ok => { const add = document.head.appendChild.bind(document.head); document.head.appendChild = s => { if(/t3d/.test(s.src || '')) fetch(s.src).then(r => r.text()).then(t => ok({ src: s.src.split('/').pop(), size: t.length, text: t })); return add(s); };
    [...document.querySelectorAll('.t-plq')].find(e => /New game/.test(e.textContent)).click(); setTimeout(() => document.querySelector('.npick.you .med').click(), 300); setTimeout(() => document.querySelectorAll('.npick.bot .med')[2].click(), 600); setTimeout(() => [...document.querySelectorAll('button')].find(e => /Start game/.test(e.textContent)).click(), 900); }));
  const same = used.text === fs.readFileSync(path.join(NEW, 't3d.js'), 'utf8');
  console.log(same ? 'ok' : 'FAIL', 'the updated page uses its own 3D table:', used.src, used.size, 'asked from the site:', got.join(' ') || 'nothing');
  await b.close(); srv.close(); process.exit(same ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
