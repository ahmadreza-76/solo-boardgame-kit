import { build } from 'esbuild';
import fs from 'fs';
await build({ entryPoints:['src/ui/main.jsx'], define:{ __LEGACY_SPRITES__:'true' }, bundle:true, jsx:'automatic', jsxImportSource:'preact', format:'iife', minify:true, outfile:'dist/app.js', target:'es2020' });
const css = fs.readFileSync('web/style.css','utf8');
const js = fs.readFileSync('dist/app.js','utf8').replace(/<\/script/gi,'<\\/script');
const head = `<title>Imperium Solo</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>${fs.readFileSync('web/fonts/fonts.css','utf8')}${css}</style>`;
const bodyInner = `<div id="app"></div>\n<script>${js}</script>`;
fs.writeFileSync('dist/artifact.html', head + '\n' + bodyInner + '\n');
fs.writeFileSync('dist/index.html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><script>try{var p=JSON.parse(localStorage.getItem('imperium-solo-prefs')||'{}');document.documentElement.dataset.skin=p.skin||'table'}catch(e){document.documentElement.dataset.skin='table'}</script>\n${head}</head><body>\n${bodyInner}\n</body></html>\n`);
console.log('built', (fs.statSync('dist/artifact.html').size/1024|0)+'KB');

// ---------- offline app (installable web app with a service worker) ----------
import crypto from 'crypto';
import path from 'path';
const OFF = process.env.OFF_DIR || 'dist-offline';
fs.rmSync(OFF, { recursive: true, force: true }); fs.mkdirSync(OFF);
const ASRC = fs.existsSync('assets/img') ? 'assets' : 'dist';
// the plain build in dist/ uses the same images (linked, so local tests can serve dist/)
if(ASRC === 'assets') for(const d of ['img', 'bot', 'nations', 'spot']) if(fs.existsSync('assets/' + d) && !fs.existsSync('dist/' + d)) fs.symlinkSync(path.resolve('assets/' + d), 'dist/' + d);
const assetDirs = ['img', 'bot', 'nations', 'spot'].filter(d => fs.existsSync(ASRC + '/' + d));
const assets = [];
for(const d of assetDirs){ fs.mkdirSync(path.join(OFF, d)); for(const f of fs.readdirSync(ASRC + '/' + d)){ fs.copyFileSync(`${ASRC}/${d}/${f}`, `${OFF}/${d}/${f}`); assets.push(`./${d}/${f}`); } }
fs.mkdirSync(OFF + '/icons'); for(const f of fs.readdirSync('web/icons')) fs.copyFileSync('web/icons/' + f, `${OFF}/icons/${f}`);
const icons = fs.readdirSync('web/icons').map(f => './icons/' + f);
// bundled fonts and theme textures (offline too)
for(const d of ['fonts', 'theme']){ fs.mkdirSync(`${OFF}/${d}`); for(const f of fs.readdirSync('web/' + d)) if(!f.endsWith('.css')){ fs.copyFileSync(`web/${d}/${f}`, `${OFF}/${d}/${f}`); icons.push(`./${d}/${f}`); }
  if(!fs.existsSync('dist/' + d)) fs.symlinkSync(path.resolve('web/' + d), 'dist/' + d); }
fs.writeFileSync(OFF + '/manifest.webmanifest', JSON.stringify({
  name: 'Imperium Solo', short_name: 'Imperium', start_url: './', scope: './', display: 'standalone',
  background_color: '#efe9df', theme_color: '#1f3b6e', orientation: 'any',
  icons: [{ src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: './icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
}, null, 1));
const offHead = `<link rel="manifest" href="./manifest.webmanifest"><meta name="theme-color" content="#1f3b6e">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Imperium">
<meta name="apple-mobile-web-app-status-bar-style" content="default"><link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">
<style>#offline-pill{position:fixed;left:max(12px,env(safe-area-inset-left,0px));bottom:max(12px,env(safe-area-inset-bottom,0px));z-index:99;background:var(--panel);color:var(--fg);border:1px solid var(--line2);border-radius:99px;padding:.35rem .8rem;font:500 12px Inter,system-ui,sans-serif;box-shadow:var(--shadow)}</style>`;
const offScript = `<script>
(function(){
  if(!('serviceWorker' in navigator)) return;
  var pill = null, hideT = null;
  function show(t, stay){ if(!pill){ pill = document.createElement('div'); pill.id = 'offline-pill'; pill.setAttribute('role','status'); document.body.appendChild(pill); }
    pill.textContent = t; pill.hidden = false; clearTimeout(hideT); if(!stay) hideT = setTimeout(function(){ pill.hidden = true; }, 4000); }
  navigator.serviceWorker.addEventListener('message', function(e){ var d = e.data || {};
    if(d.type === 'progress') show('Saving the app for offline use… ' + Math.round(100 * d.n / d.total) + '%', true);
    if(d.type === 'ready'){ try { localStorage.setItem('imperium-offline-ready', d.version); } catch(x){} show('Ready to play offline.'); } });
  var first = !navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').then(function(){ if(first) show('Saving the app for offline use…', true); })
    .catch(function(err){ console.warn('sw', err); show('Offline mode could not be set up in this browser.'); });
  if(navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function(){});
})();
</script>`;
// the stand-alone app bundles Firebase sync (config from firebase.config.json, or FIREBASE_CONFIG_FILE for tests)
await build({ entryPoints:['src/ui/main-fb.jsx'], define:{ __LEGACY_SPRITES__:'false' }, bundle:true, jsx:'automatic', jsxImportSource:'preact', format:'iife', minify:true, outfile:'dist/app-fb.js', target:'es2020' });
const cfgFile = process.env.FIREBASE_CONFIG_FILE || 'firebase.config.json';
const fbCfg = fs.existsSync(cfgFile) ? JSON.parse(fs.readFileSync(cfgFile, 'utf8')) : null;
const fbJs = fs.readFileSync('dist/app-fb.js','utf8').replace(/<\/script/gi,'<\\/script'); fs.rmSync('dist/app-fb.js');
const offBody = `<div id="app"></div>\n<script>window.__FIREBASE_CONFIG__ = ${JSON.stringify(fbCfg).replace(/</g, '\\u003c')};</script>\n<script>${fbJs}</script>`;
const offHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><script>try{var p=JSON.parse(localStorage.getItem('imperium-solo-prefs')||'{}');document.documentElement.dataset.skin=p.skin||'table'}catch(e){document.documentElement.dataset.skin='table'}</script>\n${head}\n${offHead}</head><body>\n${offBody}\n${offScript}\n</body></html>\n`;
if(fbCfg && fbCfg.projectId && !fbCfg.emulator){
  fs.writeFileSync('firebase.json', JSON.stringify({ hosting: { public: OFF, ignore: ['HOW-TO-INSTALL.md'],
    headers: [{ source: '/@(index.html|sw.js|manifest.webmanifest)', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }, { source: '/', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }] },
    firestore: { rules: 'firestore.rules' } }, null, 1));
  fs.writeFileSync('.firebaserc', JSON.stringify({ projects: { default: fbCfg.projectId } }, null, 1));
}
fs.writeFileSync(OFF + '/index.html', offHtml);
const hash = b => crypto.createHash('sha1').update(b).digest('hex').slice(0, 12);
const files = {};
for(const f of ['./', './index.html', './manifest.webmanifest', ...icons, ...assets]) files[f] = hash(fs.readFileSync(path.join(OFF, f === './' ? 'index.html' : f)));
const version = hash(JSON.stringify(files)).slice(0, 10);
fs.writeFileSync(OFF + '/sw.js', fs.readFileSync('web/sw.js', 'utf8').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)));
fs.copyFileSync('web/HOW-TO-INSTALL.md', OFF + '/HOW-TO-INSTALL.md');
console.log('offline app', Object.keys(files).length, 'files, version', version);
