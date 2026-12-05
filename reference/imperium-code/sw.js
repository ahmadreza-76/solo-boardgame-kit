// Offline cache for Imperium Solo. The version and file list are filled in by build.mjs.
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = 'imperium-' + VERSION;

async function tell(msg){ for(const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage(msg); }

const LIST = './__files.json';   // the file -> hash map this cache was built from

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // files that did not change since the last version are copied from the old cache, not downloaded
    const old = [];
    for(const k of await caches.keys()) if(/^imperium-[0-9a-f]+$/.test(k) && k !== CACHE){
      const c = await caches.open(k); const r = await c.match(LIST);
      if(r) try { old.push([c, await r.json()]); } catch(err){}
    }
    const urls = Object.keys(FILES);
    const todo = [];
    for(const u of urls){
      let hit = null;
      for(const [c, map] of old) if(map[u] === FILES[u]){ hit = await c.match(u); if(hit) break; }
      if(hit) await cache.put(u, hit); else todo.push(u);
    }
    let n = 0; const total = todo.length;
    async function worker(){   // a few at a time so progress can be shown; a failed file is retried once
      while(todo.length){
        const f = todo.shift();
        try { await cache.add(new Request(f, { cache: 'reload' })); }
        catch(err){ await cache.add(new Request(f, { cache: 'reload' })); }
        n++; if(total > 3 && (n % 5 === 0 || n === total)) tell({ type: 'progress', n, total });
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()]);
    await cache.put(LIST, new Response(JSON.stringify(FILES), { headers: { 'content-type': 'application/json' } }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for(const k of await caches.keys()) if(k.startsWith('imperium-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
    tell({ type: 'ready', version: VERSION });
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  if(url.origin === location.origin){
    // the page itself: newest from the network when online, cached copy when not
    if(req.mode === 'navigate'){
      e.respondWith((async () => {
        try {
          const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 3000);
          const res = await fetch(req, { signal: ctl.signal }); clearTimeout(t);
          return res;
        } catch(err){ return (await caches.match('./index.html', { ignoreSearch: true })) || (await caches.match('./')); }
      })());
      return;
    }
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
    return;
  }
  // Google Fonts: keep a copy once seen; the app falls back to system fonts otherwise
  if(/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)){
    e.respondWith((async () => {
      const cache = await caches.open('imperium-fonts');
      const hit = await cache.match(req); if(hit) return hit;
      try { const res = await fetch(req); cache.put(req, res.clone()); return res; } catch(err){ return Response.error(); }
    })());
  }
});
