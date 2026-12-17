// Saved games: every game is kept on this device (localStorage) and, when the
// page runs as a claude.ai artifact with the db capability, synced to the
// viewer's private store so the same games show up on all their devices.
//
// Local:  game-index-v3        { [gid]: meta }
//         game-g-<gid>         JSON state of an ongoing game
// Remote: data/users/<uid>/m_<gid> { kind:'meta', ...meta }
//         data/users/<uid>/s_<gid> { kind:'state', gid, updatedAt, state:"<json>" }
// meta.updatedAt decides which copy wins; a deleted game keeps a small
// tombstone (meta.deleted) so other devices drop it too.

const IDX = 'game-index-v3', GK = id => 'game-g-' + id, OLD = 'game-solo-v2';
const MAX_DOC = 240 * 1024;

export const SV = { index: {}, sync: 'local', note: '' };
let listeners = new Set();
export function onSaves(f){ listeners.add(f); return () => listeners.delete(f); }
const changed = () => { for(const f of listeners) f(); };

const ls = {
  get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
  set(k, v){ try { localStorage.setItem(k, v); return true; } catch(e){ return false; } },
  del(k){ try { localStorage.removeItem(k); } catch(e){} },
};
function saveIndex(){ ls.set(IDX, JSON.stringify(SV.index)); }
try { SV.index = JSON.parse(ls.get(IDX) || '{}') || {}; } catch(e){ SV.index = {}; }

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- meta (what the Games tab shows) ----------
const DIFFN = { chieftain:'Chieftain', warlord:'Warlord', imperator:'Imperator', sovereign:'Sovereign', overlord:'Overlord' };
export const diffName = d => DIFFN[d] || d || '';
export function variantsOf(o){
  const v = [];
  if(o.trade) v.push('Trade Routes');
  if(o.lowAggr) v.push('Lowered aggression');
  if(o.short) v.push('Short game');
  if(o.practice) v.push('Practice mode');
  return v;
}
function scoreSum(s){
  if(!s) return null;
  return { total: s.total, cardTotal: s.cardTotal, progress: s.progress, resPts: s.resPts || 0,
    unrest: s.unrest && typeof s.unrest === 'object' ? { n: s.unrest.n, vp: s.unrest.vp } : s.unrest,
    cats: (s.cats || []).map(c => ({ label: c.label, n: c.n, vp: c.vp })),
    // every scored card (name, where it was, VP, why) and the resources left, so a finished game can be re-checked
    lines: (s.lines || []).map(l => ({ n: l.name, at: l.host ? l.loc + ':' + l.host : l.loc, vp: l.vp, why: l.why || '', ...(l.cid ? { c: l.cid } : {}), ...(l.special ? { sp: 1 } : {}), ...(l.unrest ? { u: 1 } : {}) })), res: s.res ? { ...s.res } : null };
}
export function metaOf(G){
  const o = G.opts || {}; const over = G.phase === 'over' && G.result && G.result.player;
  return {
    id: G.gid, created: G.created || Date.now(), updatedAt: Date.now(),
    player: G.p.nation, playerSide: o.playerSide || 'B', bot: G.b ? G.b.nation : null,
    difficulty: o.practice ? null : o.difficulty, commons: o.commons, variants: variantsOf(o),
    round: G.round, status: over ? 'finished' : 'ongoing',
    ...(o.campaign ? { campaign: { id: o.campaign.id, no: o.campaign.no } } : {}),
    result: over ? { winner: G.result.winner, collapse: !!G.result.collapse, player: scoreSum(G.result.player), bot: scoreSum(G.result.bot) } : null,
  };
}

// state as a string small enough for one db document (trims old log lines)
export function packState(G){
  let s = JSON.stringify(G);
  if(s.length <= MAX_DOC) return s;
  const g = JSON.parse(s);
  while(s.length > MAX_DOC && g.log.length > 40){ g.log = g.log.slice(Math.floor(g.log.length / 3)); s = JSON.stringify(g); }
  return s;
}

// ---------- local ----------
export function listGames(){
  const all = Object.values(SV.index).filter(m => m && !m.deleted);
  return {
    ongoing: all.filter(m => m.status === 'ongoing').sort((a, b) => b.updatedAt - a.updatedAt),
    finished: all.filter(m => m.status === 'finished').sort((a, b) => b.updatedAt - a.updatedAt),
  };
}
export function localState(id){ try { const s = ls.get(GK(id)); return s ? JSON.parse(s) : null; } catch(e){ return null; } }

let lastSaved = {};   // gid -> packed state string, to skip unchanged saves
export function saveGame(G){
  if(!G || !G.gid) return;
  const prev = SV.index[G.gid];
  if(prev && prev.status === 'finished' && G.phase === 'over') return;   // already recorded
  const s = packState(G);
  if(lastSaved[G.gid] === s) return;
  lastSaved[G.gid] = s;
  const meta = metaOf(G); if(prev) meta.created = prev.created || meta.created;
  SV.index[G.gid] = meta; saveIndex();
  if(meta.status === 'finished') ls.del(GK(G.gid));
  else if(!ls.set(GK(G.gid), s)) SV.note = 'This device is out of storage space: the game could not be saved here.';
  queuePush(G.gid, meta.status === 'finished' ? null : s);
  changed();
}
// a record that has no game state (a campaign): saved and synced like a game's meta
export function putRecord(m){
  m.updatedAt = Math.max(Date.now(), (SV.index[m.id] && SV.index[m.id].updatedAt || 0) + 1);
  SV.index[m.id] = m; saveIndex(); queuePush(m.id, null); changed();
}
export function deleteGame(id){
  const m = SV.index[id]; if(!m) return;
  SV.index[id] = { id, deleted: true, updatedAt: Date.now() }; saveIndex();
  ls.del(GK(id)); ls.del('imperium-undo-' + id); delete lastSaved[id];
  queuePush(id, null);
  changed();
}

// the single save from before the Games tab existed
(function migrate(){
  const s = ls.get(OLD); if(!s) return;
  try {
    const G = JSON.parse(s);
    if(G && G.p && G.phase !== 'over'){ G.gid = G.gid || newId(); G.created = G.created || Date.now(); saveGame(G); }
  } catch(e){}
  ls.del(OLD);
})();

// ---------- remote (claude.ai artifact db) ----------
let db = null, uid = null, col = null;
const pending = new Map();   // gid -> state string | null (null = no state doc)
let pushing = false, pushTimer = null;

// Firestore takes no undefined values and no arrays directly inside arrays (older records had score lines as arrays)
function fsSafe(v, inArr){
  if(Array.isArray(v)) return inArr ? JSON.stringify(v) : v.map(x => fsSafe(x, true));
  if(v && typeof v === 'object'){ const o = {}; for(const k in v) if(v[k] !== undefined) o[k] = fsSafe(v[k], false); return o; }
  return v;
}
function queuePush(gid, state){
  pending.set(gid, state);
  if(!db) return;
  clearTimeout(pushTimer); pushTimer = setTimeout(flush, 1200);
}
async function flush(){
  if(pushing || !db) return; pushing = true;
  let cur = null;
  try {
    while(pending.size){
      const [gid, state] = cur = pending.entries().next().value; pending.delete(gid);
      const meta = SV.index[gid]; if(!meta) continue;
      await retry(() => col.doc('m_' + gid).set({ kind: 'meta', ...fsSafe(meta) }));
      if(state) await retry(() => col.doc('s_' + gid).set({ kind: 'state', gid, updatedAt: meta.updatedAt, state }));
      else await retry(() => col.doc('s_' + gid).delete());
    }
    if(SV.sync !== 'on'){ SV.sync = 'on'; changed(); }
  } catch(e){
    console.warn('sync write failed', e);
    if(cur && !pending.has(cur[0])) pending.set(cur[0], cur[1]);   // try that record again later
    SV.sync = e && e.code === 'quota_exceeded' ? 'full' : 'offline'; changed();
    clearTimeout(pushTimer); pushTimer = setTimeout(flush, 15000);
  }
  pushing = false;
  if(pending.size){ clearTimeout(pushTimer); pushTimer = setTimeout(flush, 1200); }
}
async function retry(f){
  try { return await f(); }
  catch(e){ if(e && e.code === 'unavailable'){ await new Promise(r => setTimeout(r, 600 + Math.random() * 900)); return f(); } throw e; }
}

// fetch a game's state from the store (used when it was played on another device)
export async function remoteState(id){
  if(!col) return null;
  try { const d = await retry(() => col.doc('s_' + id).get()); return d.exists ? JSON.parse(d.data().state) : null; }
  catch(e){ return null; }
}

let onRemoteGame = null;   // (gid, G) => void : lets the open game follow another device
export function setRemoteHandler(f){ onRemoteGame = f; }

function mergeRemote(snap){
  let dirty = false;
  const seen = new Set();
  for(const d of snap.docs){
    const r = d.data(); if(!r || !r.id) continue;
    const id = r.id; seen.add(id);
    const loc = SV.index[id];
    if(!loc || (r.updatedAt || 0) > (loc.updatedAt || 0)){
      const { kind, ...meta } = r;
      SV.index[id] = meta; dirty = true;
      if(meta.type === 'campaign'){}
      else if(meta.deleted || meta.status === 'finished'){ ls.del(GK(id)); delete lastSaved[id]; if(meta.deleted) onRemoteGame && onRemoteGame(id, null); }
      else remoteState(id).then(G => {
        if(!G || !SV.index[id] || SV.index[id].updatedAt !== meta.updatedAt) return;
        const s = JSON.stringify(G); ls.set(GK(id), s);
        onRemoteGame && onRemoteGame(id, G);
      });
    } else if((loc.updatedAt || 0) > (r.updatedAt || 0) && !pending.has(id)){
      pending.set(id, loc.status === 'ongoing' && !loc.deleted ? ls.get(GK(id)) : null);
    }
  }
  // games only this device knows about: upload them
  for(const [id, m] of Object.entries(SV.index)) if(!seen.has(id) && !pending.has(id) && !m.deleted)
    pending.set(id, m.status === 'ongoing' ? ls.get(GK(id)) : null);
  if(dirty){ saveIndex(); changed(); }
  if(pending.size){ clearTimeout(pushTimer); pushTimer = setTimeout(flush, 400); }
}

// backend for the stand-alone (Firebase) build; the claude.ai build leaves it null
let backend = null, unsub = null;
export function useBackend(b){ backend = b; SV.backend = b.kind; }
export const signIn = (e, p) => backend.signIn(e, p);
export const signUp = (e, p) => backend.signUp(e, p);
// sign out: only the signed-in account's games live on the device, so signing out uploads what is
// waiting and then clears them (owner, 2026-12-12). Games played signed out join the next account
// that signs in (the first sync uploads everything the store doesn't have; newest copy wins).
let synced = false;   // the store answered at least once since this account was attached
let onWipe = null;
export function setWipeHandler(f){ onWipe = f; }
export const unsynced = () => !db ? 0 : synced ? pending.size : Object.values(SV.index).filter(m => !m.deleted).length;
export async function signOut(force){
  for(let i = 0; i < 25 && db && synced && (pending.size || pushing) && navigator.onLine !== false; i++){
    if(!pushing){ clearTimeout(pushTimer); await flush(); } else await new Promise(r => setTimeout(r, 300));
  }
  const left = unsynced();
  if(left && !force) return { left };
  await backend.signOut();
  wipeLocal();
  return { left: 0 };
}
function wipeLocal(){
  for(const id of Object.keys(SV.index)){ ls.del(GK(id)); ls.del('imperium-undo-' + id); }
  SV.index = {}; saveIndex(); lastSaved = {}; pending.clear(); clearTimeout(pushTimer);
  onWipe && onWipe(); changed();
}
export const resetPassword = e => backend.reset(e);
// bug reports (src/ui/BugReport.jsx): only the Firebase build can send them
export const canReport = () => !!(backend && backend.report);
export const sendReport = r => backend.report(r);

function attach(c){
  col = c; db = true; synced = false;
  let first = true;
  const timer = setTimeout(() => { if(first){ SV.sync = 'offline'; changed(); } }, 10000);
  unsub = col.where('kind', '==', 'meta').onSnapshot(snap => {
    if(snap.metadata.fromCache) return;   // wait for the store's own answer
    if(first){ first = false; clearTimeout(timer); }
    if(SV.sync !== 'on' && !pushing){ SV.sync = 'on'; changed(); }
    mergeRemote(snap); synced = true;
  }, err => {
    clearTimeout(timer); console.warn('sync listener', err);
    SV.sync = err && (err.code === 'revoked' || err.code === 'not_granted') ? 'local' : 'offline'; changed();
  });
}
function detach(){ if(unsub) unsub(); unsub = null; col = null; db = null; }

export async function startSync(){
  if(typeof window !== 'undefined'){
    window.addEventListener('offline', () => { if(db){ SV.sync = 'offline'; changed(); } });
    window.addEventListener('online', () => { if(db){ clearTimeout(pushTimer); pushTimer = setTimeout(flush, 500); } });
  }
  if(backend){
    SV.sync = 'connecting'; changed();
    backend.onUser(u => {
      detach(); SV.user = u;
      if(!u){ SV.sync = 'signedout'; changed(); return; }
      SV.sync = navigator.onLine === false ? 'offline' : 'connecting'; changed();
      attach(backend.col(u.uid));
    });
    return;
  }
  const c = typeof window !== 'undefined' && window.claude;
  if(!c || typeof c.use !== 'function'){ SV.sync = 'local'; changed(); return; }
  SV.sync = 'connecting'; changed();
  try {
    const [d, u] = await Promise.all([c.use('db'), c.use('user')]);
    uid = u ? await u.id() : null;
    if(!d || !uid){ SV.sync = 'local'; changed(); return; }
    attach(d.collection('data/users/' + uid));
  } catch(e){ SV.sync = 'local'; changed(); return; }
}

// ---------- save codes (move a game between the claude.ai page and the offline app) ----------
export function exportCode(ids){
  const games = [];
  for(const id of ids){
    const m = SV.index[id]; if(!m || m.deleted) continue;
    let st = m.status === 'ongoing' ? localState(id) : null;
    if(st && st.log && st.log.length > 150) st = { ...st, log: st.log.slice(-150) };
    games.push({ meta: m, state: st });
  }
  return 'IMPSOLO1:' + btoa(unescape(encodeURIComponent(JSON.stringify(games))));
}
export function importCode(code){
  const t = String(code || '').trim().replace(/^IMPSOLO1:/, '');
  let games;
  try { games = JSON.parse(decodeURIComponent(escape(atob(t.replace(/\s+/g, ''))))); } catch(e){ return 'That save code could not be read.'; }
  if(!Array.isArray(games)) return 'That save code could not be read.';
  let n = 0;
  for(const g of games){
    const m = g && g.meta; if(!m || !m.id) continue;
    const loc = SV.index[m.id];
    if(loc && !loc.deleted && (loc.updatedAt || 0) >= (m.updatedAt || 0)) continue;
    SV.index[m.id] = { ...m, updatedAt: Math.max(m.updatedAt || 0, Date.now()) };
    let s = null;
    if(m.status === 'ongoing' && g.state){ s = JSON.stringify(g.state); ls.set(GK(m.id), s); }
    queuePush(m.id, s); n++;
  }
  saveIndex(); changed();
  return n ? `Imported ${n} game${n > 1 ? 's' : ''}.` : 'Those games are already here (same or newer).';
}
