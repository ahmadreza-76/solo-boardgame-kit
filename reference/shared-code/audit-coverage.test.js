// Card-effect coverage audit (2026-12-08, after the Will Riker bug): run every operation of every card many times from
// rich random states with random answers, and record for each step and each condition of its effect tree whether it
// ever took effect (step returned true) and whether each condition was ever true and ever false.
// A condition that is never true, or a step that never does anything, is how the Riker bug looked: printed in the
// app, offered to the player, but dead. Output: test/.out/coverage.txt (one line per suspicious node).
// Run: node test/run.mjs coverage -- [runsPerOp]
import fs from 'fs';
import { newGame, CREWS } from '../../src/engine/setup.js';
import * as K from '../../src/engine/core.js';
import { runOp, newCtx, TRACE } from '../../src/engine/fx/run.js';
import { parseTyped } from '../../src/engine/fx/parse.js';
import { MARKET_SUITS } from '../../src/engine/util.js';
import { CARDS } from '../../src/engine/cardinfo.js';
import CT from '../../src/data/cardtext.json';

const RUNS = +(process.argv[2] || 40);
const R = seed => { let x = seed >>> 0; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); };
const POOL = Object.values(CARDS).filter(c => ['person', 'cargo', 'ship', 'ally', 'incident', 'encounter', 'directive'].includes(c.suit) && !/^(ref|stardate|acc)/.test(c.pos));
const SHIPS = POOL.filter(c => c.suit === 'ship'), PERSONS = POOL.filter(c => c.suit === 'person');
const LOCS = Object.values(CARDS).filter(c => c.suit === 'location');

export function richState(rnd, crew, bot, seed){
  const G = newGame({ sets: ['core', 'tbg', 'sc', 'promo'], crew, botCrew: bot, difficulty: 'commander', seed });
  G.active = 'p'; G.phase = 'action';
  const pickC = l => l[Math.floor(rnd() * l.length)];
  const add = (s, zone, c) => { const u = K.newInst(G, c.k, s); G[s][zone].push(u); return u; };
  for(const s of ['p', 'b']){
    const P = G[s], rich = rnd() < 0.8;
    P.actions = s === 'p' ? 3 : 0;
    P.res.dil = rich ? 2 + Math.floor(rnd() * 8) : Math.floor(rnd() * 2); P.res.lat = rich ? 1 + Math.floor(rnd() * 5) : 0; P.res.glory = Math.floor(rnd() * (rnd() < 0.2 ? 18 : 8));
    for(const sp of ['research', 'influence', 'military']){ P.spec[sp] = Math.floor(rnd() * (rnd() < 0.2 ? 16 : 13)); P.specMax[sp] = Math.max(P.spec[sp], P.specMax[sp] || 0); }
    if(s === 'p' && rnd() < 0.93) for(let i = 0; i < 1 + Math.floor(rnd() * 8); i++) add(s, 'hand', pickC(POOL));
    for(let i = 0; i < 1 + Math.floor(rnd() * 6); i++) add(s, 'discard', pickC(POOL));
    for(let i = 0; i < Math.floor(rnd() * 4); i++) add(s, 'deck', pickC(POOL));
    for(let i = 0; i < Math.floor(rnd() * (rnd() < 0.3 ? 14 : 3)); i++) add(s, 'log', pickC(POOL));
    if(rnd() < 0.5) add(s, 'staging', pickC(POOL));
    // controlled locations with away teams
    for(let i = 0; i < Math.floor(rnd() * 3); i++){ const l = add(s, 'locs', pickC(LOCS)); G.inst[l].at = { p: 0, b: 0 }; if(P.atPool > 0 && rnd() < 0.6){ K.sendTeam(G, s, l); } }
    // deployed ships (some exhausted, some with beamed cards), at NZ or own locations
    for(let i = 0; i < Math.floor(rnd() * 3); i++){
      const sh = add(s, 'fleet', pickC(SHIPS)); G.inst[sh].at = null;
      const where = [...G.m.nz.filter(Boolean), ...P.locs]; if(where.length && rnd() < 0.7) G.inst[sh].at = pickC(where);
      if(rnd() < 0.3) G.inst[sh].ex = true;
      for(let j = 0; j < Math.floor(rnd() * 3); j++){ const b = K.newInst(G, pickC(rnd() < 0.7 ? PERSONS : POOL).k, s); G[s].hand.push(b); if(K.beam(G, b, sh) === false) G[s].hand.pop(); }
    }
    if(rnd() < 0.6){ const d = add(s, 'duty', pickC(PERSONS)); if(rnd() < 0.3) G.inst[d].ex = true; }
    // away teams on neutral locations
    for(const l of G.m.nz) if(l && P.atPool > 0 && rnd() < 0.5) for(let k = 0; k < 1 + Math.floor(rnd() * 3) && P.atPool > 0; k++) K.sendTeam(G, s, l);
    if(rnd() < 0.3) G.inst[P.captain].ex = true;
  }
  for(const x of MARKET_SUITS) if(G.m.slot[x] && rnd() < 0.4) G.inst[G.m.slot[x]].tok = { glory: 1 + Math.floor(rnd() * 2), dil: rnd() < 0.3 ? 2 : 0, lat: 0 };
  for(let i = 0; i < 3; i++) G.m.junk.push(K.newInst(G, pickC(POOL).k));
  if(rnd() < 0.3) G.p.hand.push(G.m.incident.pop());
  return G;
}

// node identity: walk the tree, give every step/condition a readable path
function label(n){ return n.op ? n.op + (n.key ? '"' + n.key.slice(0, 60) + '"' : '') : 'cond:' + n.k + (n.key ? '"' + n.key + '"' : n.text ? '"' + n.text.slice(0, 50) + '"' : ''); }
function index(tree){
  const ids = new Map(); const walk = (n, path) => { if(!n || typeof n !== 'object') return; if(Array.isArray(n)){ n.forEach((x, i) => walk(x, path + '[' + i + ']')); return; }
    if(n.op || n.k){ const p = path + '/' + label(n); if(!ids.has(n)) ids.set(n, p); for(const [k, v] of Object.entries(n)) if(v && typeof v === 'object') walk(v, p + '.' + k); } else for(const [k, v] of Object.entries(n)) if(v && typeof v === 'object') walk(v, path + '.' + k); };
  walk(tree, ''); return ids;
}
function drive(gen, rnd){
  let r = gen.next(), n = 0;
  while(!r.done){
    if(++n > 300) throw new Error('too many prompts');
    const p = r.value; let a;
    if(p.kind === 'pick'){ const k = p.min + Math.floor(rnd() * (p.max - p.min + 1)); const items = p.items.slice().sort(() => rnd() - 0.5); a = { keys: items.slice(0, k).map(i => i.key) }; }
    else if(p.kind === 'choose'){ const live = p.options.map((o, i) => i).filter(i => !p.options[i].disabled); a = { i: live.length ? live[Math.floor(rnd() * live.length)] : 0 }; }
    else if(p.kind === 'confirm') a = { yes: rnd() < 0.75 };
    else a = { skip: rnd() < 0.5 };
    r = gen.next(a);
  }
}
const RUNNABLE = /^(PLAY|ATTACK PLAY|ACTIVATION|ATTACK ACTIVATION|RESUPPLY|CLEAN-UP|CONTROL|ATTACK CONTROL|REACTION|ATTACK REACTION|SUPPORT)$/;
const out = []; let runs = 0, errs = 0, gi = 0;
for(const [k, ops] of Object.entries(CT)){
  const c = CARDS[k]; if(!c) continue;
  ops.forEach((o, oi) => {
    if(!o.text || !RUNNABLE.test(o.t)) return;
    const typed = parseTyped(o.t, o.text); const tree = typed.op === 'reaction' ? typed.body : typed;
    if(!tree || tree.op === 'botOnly') return;
    const ids = index(tree); const stat = new Map(); for(const p of ids.values()) stat.set(p, { v: 0, t: 0, f: 0 });
    TRACE.fn = (kind, node, r) => { const p = ids.get(node); if(!p) return; const st = stat.get(p); st.v++; if(r) st.t++; else st.f++; };
    for(let i = 0; i < RUNS; i++){
      gi++; const rnd = R(gi * 7919 + i);
      const crew = CREWS[gi % CREWS.length], bot = CREWS[(gi + 5) % CREWS.length];
      try {
        const G = richState(rnd, crew, bot, gi);
        const uid = K.newInst(G, k, 'p');
        const where = /PLAY/.test(o.t) || o.t === 'SUPPORT' ? 'staging' : c.suit === 'location' ? 'locs' : c.suit === 'ship' ? 'fleet' : c.suit === 'captain' ? 'status' : c.suit === 'person' ? 'duty' : 'fleet';
        if(c.suit === 'captain' && !/PLAY/.test(o.t)){ G.p.captain = uid; } else G.p[where].push(uid);
        if(where === 'locs') G.inst[uid].at = { p: rnd() < 0.6 ? 1 : 0, b: 0 };
        if(where === 'fleet') G.inst[uid].at = rnd() < 0.5 ? G.m.nz[0] : (G.p.locs[0] || G.m.nz[1]);
        if(where === 'locs' || where === 'fleet'){ // cards beamed here, resources here, own/opponent ships here, exhausted
          for(let j = 0; j < (rnd() < 0.6 ? 1 + Math.floor(rnd() * 4) : 0); j++){ const bl = rnd() < 0.6 ? PERSONS : POOL; const b = K.newInst(G, bl[Math.floor(rnd() * bl.length)].k, 'p'); G.p.hand.push(b); if(K.beam(G, b, uid) === false) G.p.hand.pop(); }
          if(rnd() < 0.4) G.inst[uid].tok = { dil: Math.floor(rnd() * 6), lat: Math.floor(rnd() * 2), glory: 0 };
          if(where === 'locs') for(const sd of ['p', 'b']) for(const sh of G[sd].fleet) if(sh !== uid && rnd() < 0.3) G.inst[sh].at = uid;
        }
        if(rnd() < 0.3) G.inst[uid].ex = true;
        for(const l of G.p.locs) if(rnd() < 0.2) G.inst[l].ex = true;
        const ctx = newCtx(G, 'p', uid); if(/ATTACK/.test(o.t)) ctx.attack = true;
        if(typed.op === 'reaction'){ // the card that set the reaction off
          const suits = [...o.text.split(',')[0].matchAll(/\[([A-Z]+)\]/g)].map(m => m[1].toLowerCase());
          const pool0 = [...POOL, ...LOCS].filter(c2 => !suits.length || suits.includes(c2.suit)); const pool = pool0.length ? pool0 : POOL; const e = K.newInst(G, pool[Math.floor(rnd() * pool.length)].k, 'p');
          const z = K.C(G, e).suit === 'location' ? 'locs' : /deploy|warp|exhaust/i.test(o.text) && K.C(G, e).suit === 'ship' ? 'fleet' : /promot/i.test(o.text) ? 'duty' : /discard/i.test(o.text) ? 'discard' : 'hand';
          G.p[z].push(e); if(z === 'fleet') G.inst[e].at = G.m.nz[1]; ctx.last = e; ctx.ev = { uid: e, s: 'p' };
        }
        drive(runOp(G, ctx, tree), rnd); runs++;
      } catch(e){ errs++; if(!out.some(l => l.startsWith(`ERROR ${k} ${c.n} [${o.t}#${oi}]`))) out.push(`ERROR ${k} ${c.n} [${o.t}#${oi}] ${e.message}`); }
    }
    TRACE.fn = null;
    for(const [p, st] of stat){
      const isCond = /\/cond:[^/]*$/.test(p);
      if(isCond ? (st.t === 0 || st.f === 0) : st.t === 0) out.push(`${k}\t${c.n}\t${o.t}#${oi}\t${isCond ? (st.v === 0 ? 'COND-NEVER-EVALUATED' : st.t === 0 ? 'COND-NEVER-TRUE' : 'COND-NEVER-FALSE') : st.v === 0 ? 'STEP-NEVER-REACHED' : 'STEP-NEVER-DID'}\tv=${st.v}\t${p}\t|| ${o.text}`);
    }
  });
}
fs.writeFileSync('test/.out/coverage.txt', out.join('\n') + '\n');
console.log(`coverage: ${runs} runs, ${errs} errors, ${out.length} suspicious nodes -> test/.out/coverage.txt`);
