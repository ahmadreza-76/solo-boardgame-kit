// Trigger checker: compares what changed in the game with the events the engine raised.
// REACTION / SUPPORT / PASSIVE "After ..." operations only fire on events, so a change that happens
// without its event (a card logged, a ship deployed, Latinum gained, a deck cycled ...) silently skips
// every card that should have reacted. the owner's Set a Course bug (2026-12-09) was this kind of miss.
// Usage: const T = trigTap(); ... T.before(G) ... (engine runs) ... T.after(G, where) -> list of misses
import * as K from '../src/engine/core.js';
import { MARKET_SUITS } from '../src/engine/util.js';

const PLAYZ = ['fleet', 'duty', 'locs', 'status'];
export function snap(G){
  const S = { inst: {}, m: { slot: { ...G.m.slot }, junk: G.m.junk.slice(), incident: new Set(G.m.incident), market: new Set([...MARKET_SUITS.flatMap(x => G.m.decks[x]), ...MARKET_SUITS.map(x => G.m.slot[x]).filter(Boolean), ...G.m.junk]) } };
  for(const s of ['p', 'b']){
    const P = G[s]; const z = {};
    for(const k of K.ZONES) z[k] = new Set(P[k] || []);
    S[s] = { z, res: { ...P.res }, spec: { ...P.spec }, atPool: P.atPool || 0, reshuffles: P.reshuffles || 0, captain: P.captain, own: new Set(Object.keys(G.inst).filter(u => G.inst[u].own === s)) };
  }
  for(const [u, i] of Object.entries(G.inst)) S.inst[u] = { ex: !!i.ex, at: typeof i.at === 'string' ? i.at : i.at ? { ...i.at } : null, bt: i.bt };
  return S;
}
const inPlaySet = (S, s) => new Set([...PLAYZ.flatMap(z => [...S[s].z[z]]), S[s].captain].filter(Boolean));
// expected events: [{ ev, s, uid? }]
export function expected(G, A, B){
  const out = [];
  for(const s of ['p', 'b']){
    const a = A[s], b = B[s];
    const grew = z => [...b.z[z]].filter(u => !a.z[z].has(u));
    // resources and specialties
    for(const r of ['dil', 'lat', 'glory']) if((b.res[r] || 0) > (a.res[r] || 0)) out.push({ ev: 'gainRes', s, r });
    for(const sp of Object.keys(b.spec || {})) if((b.spec[sp] || 0) > (a.spec[sp] || 0)) out.push({ ev: 'gainSpec', s, spec: sp });
    // card movement
    for(const u of grew('log')) out.push({ ev: 'log', s, uid: u });
    for(const u of grew('fleet')) out.push({ ev: 'deploy', s, uid: u });
    for(const u of grew('duty')) out.push({ ev: 'promote', s, uid: u });
    for(const u of grew('locs')) out.push({ ev: 'control', s, uid: u });
    for(const u of grew('staging')) if(a.z.hand.has(u)) out.push({ ev: 'play', s, uid: u });
    if(b.reshuffles > a.reshuffles) out.push({ ev: 'cycle', s });
    const ipA = inPlaySet(A, s), ipB = inPlaySet(B, s);
    for(const u of grew('discard')){
      if(a.z.hand.has(u)) out.push({ ev: 'discard', s, uid: u });
      else if(ipA.has(u)) out.push({ ev: 'dismiss', s, uid: u });
    }
    for(const u of grew('dev')) void u;
    // exhausting, warping, away teams
    for(const u of ipB) if(ipA.has(u) && A.inst[u] && !A.inst[u].ex && B.inst[u].ex) out.push({ ev: 'exhaust', s, uid: u });
    for(const u of b.z.fleet) if(a.z.fleet.has(u) && A.inst[u]?.at && B.inst[u].at && A.inst[u].at !== B.inst[u].at) out.push({ ev: 'warp', s, uid: u });
    const atOn = (S, x) => Object.entries(S.inst).reduce((n, [, i]) => n + (i.at && typeof i.at === 'object' ? i.at[x] || 0 : 0), 0);
    if(atOn(B, s) > atOn(A, s) && b.atPool < a.atPool) out.push({ ev: 'send', s });
    // incidents and gained cards
    for(const u of b.own) if(!a.own.has(u)){
      if(A.m.incident.has(u)) out.push({ ev: 'takeIncident', s, uid: u });
      else if(A.m.market.has(u) && !B.m.market.has(u)) out.push({ ev: 'gainCard', s, uid: u });
    }
    for(const u of a.own) if(!b.own.has(u) && B.m.incident.has(u)) out.push({ ev: 'returnIncident', s, uid: u });
  }
  return out;
}
// events that satisfy an expectation (some engine events stand in for others)
const SAME = { deploy: ['deploy', 'control'], control: ['control', 'deploy'], gainCard: ['gainCard'], play: ['play'] };
export function missing(exp, seen){
  return exp.filter(e => !seen.some(v => (SAME[e.ev] || [e.ev]).includes(v.ev) && (v.s || 'p') === e.s && (!e.uid || !v.uid || v.uid === e.uid) && (!e.r || v.r === e.r)));
}
// the Bot's changes only matter where one of your cards reacts to your opponent doing it
const BOT_EVENTS = new Set(['control', 'gainSpec', 'deploy', 'warp', 'log', 'returnIncident']);
// step(G) after every prompt: collects what changed; done(G) when the effect ends: what changed without its event.
// An event may come later in the same effect (a "play" is raised after its operation resolves).
export function trigTap(){
  const T = { seen: [], exp: [], A: null };
  K.TAP.ev = (G, e) => { T.seen.push(e); };
  T.before = G => { T.seen = []; T.exp = []; T.A = snap(G); };
  T.step = G => { const B = snap(G); for(const e of expected(G, T.A, B)) if(e.s === 'p' || BOT_EVENTS.has(e.ev)) T.exp.push({ ...e, at: G.log.length, title: G.fx?.prompt?.title || '', bot: !!(G.fx?.prompt?.botStep) || G.active === 'b' }); T.A = B; };
  T.done = G => { T.step(G); const m = missing(T.exp, T.seen); T.seen = []; T.exp = []; return m; };
  T.off = () => { K.TAP.ev = null; };
  return T;
}
