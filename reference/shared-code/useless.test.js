// Every PLAY/ACTIVATION the app offers must do something (owner, 2026-12-07: Hostile Contact's 2nd op without a
// <COMMUNICATION>, Tachyon Detection Grid without a SHIP). Random games; before each offered op the state is
// fingerprinted, the op is resolved answering "yes / do the most", and an op that changed nothing but moving the
// card to Staging and spending an action is reported.
import { newGame, CREWS, DIFFICULTIES } from '../src/engine/setup.js';
import * as F from '../src/engine/flow.js';
import * as K from '../src/engine/core.js';
import * as FX from '../src/engine/fx/run.js';
import { answerFx } from '../src/engine/runner.js';
import { R, check } from './helpers.js';
import { parseOp } from '../src/engine/fx/parse.js';
const N = +(process.env.GAMES || 80);
const useless = new Map(), over = new Map(), blockedN = new Map(); const snaps = []; let tried = 0, bad = 0; const seen = new Set();
function fp(G, u, keepActions){
  const c = JSON.parse(JSON.stringify(G));
  for(const k of ['log', 'rng', 'uidN', 'fx', 'evq', 'step', 'devOffer']) delete c[k];
  if(!keepActions) c.p.actions = 0; for(const s of ['p', 'b']) for(const z of ['deck', 'reserve', 'hand']) c[s][z] = [...(c[s][z] || [])].sort(); // a shuffle alone is not an effect for(const s of ['p', 'b']) { c[s].log = [...c[s].log]; }
  const z = K.zoneOf(G, u); const where = z.zone === 'staging' || z.zone === 'hand' ? 'x' : z.side + z.zone;
  for(const zz of K.ZONES) c.p[zz] = (c.p[zz] || []).filter(x => x !== u);
  const i = c.inst[u]; delete i.usedOp; delete i.act; if(i.ex && !G.p.hand.includes(u)) i.ex = 'x';
  return JSON.stringify(c) + where;
}
let CUR = null; // picks prefer cards not already in hand (finding or drawing a card you hold changes nothing)
const eager = (p, rnd) => p.kind === 'pick' ? { keys: [...p.items].sort((a, b) => (CUR && CUR.p.hand.includes(a.uid) ? 1 : 0) - (CUR && CUR.p.hand.includes(b.uid) ? 1 : 0)).slice(0, Math.max(p.min, Math.min(1, p.max))).map(i => i.key) }
  : p.kind === 'choose' ? { i: bestOpt(p.options) } : p.kind === 'confirm' ? { yes: true } : {};
// choices whose result depends on what the player picks (the op itself can do something): not reported
const CHOICE = [/^Deanna Troi-Riker #1/, /^Faith of the Heart #2/, /^Odo #1/, /^The Pakled Emperor #1/, /^Wajahut #1/, /^Jadzia Dax #2/, /^Bradward Boimler #1/, /^Orb Of Prophecy And Change #2/];
function bestOpt(opts){ let best = -1, bv = -1; opts.forEach((o, i) => { if(o.disabled) return; const m = /\+(\d+)/.exec(o.label || ''); const v = m ? +m[1] : 0; if(best < 0 || v > bv){ best = i; bv = v; } }); return Math.max(0, best); }
for(let g = 0; g < N; g++){
  const rnd = R(g * 131 + 7);
  const crew = CREWS[g % CREWS.length]; let bot = CREWS[(g * 5 + 2) % CREWS.length]; if(bot === crew) bot = CREWS[(g * 5 + 3) % CREWS.length];
  const G = newGame({ sets: ['core', 'tbg', 'sc', 'promo'], crew, botCrew: bot, difficulty: DIFFICULTIES[g % 5], board: g % 2 ? 'advanced' : 'basic', mode: 'solo', seed: g + 101 + (+process.env.SEED || 0) });
  try {
    let err = F.begin(G); if(err) throw new Error(err); let steps = 0;
    CUR = G;
    while(!(G.result && G.result.score)){
      if(++steps > 6000) throw new Error('game did not end');
      if(G.fx){ answerFx(G, eager(G.fx.prompt, rnd)); }
      else if(G.result) F.settle(G);
      else {
        const plays = G.p.hand.filter(u => F.playable(G, u)).flatMap(u => FX.cardOps(G, u, /PLAY$/).filter(o => FX.opUsable(G, 'p', u, o) && !FX.opWarn(G, 'p', u, o)).map(o => ({ u, i: o.i, text: o.text, play: true }))); // warned ops are checked separately
        const acts = F.activations(G).filter(a => !FX.opWarn(G, 'p', a.uid, FX.opsOf(G.inst[a.uid].k)[a.i])).map(a => ({ u: a.uid, i: a.i, text: a.text }));
        // the other way round: ops greyed out as doing nothing must really do nothing (run them on a copy)
        for(const u of G.p.hand) for(const o of FX.cardOps(G, u, /PLAY$/)){
          if(FX.opWhy(G, 'p', u, o)) continue; const why = FX.opWarn(G, 'p', u, o); if(!why) continue;
          const key = `${K.nameOf(G, u)} #${o.i + 1}: ${o.text}`; const nb = (blockedN.get(key) || 0); if(nb >= 3) continue; blockedN.set(key, nb + 1);
          const C = JSON.parse(JSON.stringify(G)); C.fx = null; CUR = C; const before = fp(C, u, true); K.detach(C, u); C.p.staging.push(u);
          const gen = FX.runOp(C, FX.newCtx(C, 'p', u), parseOp(o.text)); let r2 = gen.next(), gd = 0; try { while(!r2.done && gd++ < 200) r2 = gen.next(eager(r2.value, rnd)); } catch { CUR = G; continue; }
          CUR = G; if(fp(C, u, true) !== before && !CHOICE.some(x => x.test(key))) over.set(key, `${why} | ${crew} vs ${bot} g${g} | ${JSON.stringify(C.log.slice(G.log.length).map(l => l.msg))}`);
        }
        if(snaps.length < 400 && rnd() < 0.08) snaps.push(JSON.stringify(G));
        const all = [...plays, ...acts]; const r = rnd();
        if(all.length && r < 0.8){
          const a = all[Math.floor(rnd() * all.length)]; const name = K.nameOf(G, a.u); const before = fp(G, a.u); const L0 = G.log.length; const key = `${name} #${a.i + 1}: ${a.text}`; seen.add(key); tried++;
          err = a.play ? F.play(G, a.u, a.i) : F.useOp(G, a.u, a.i); if(err) throw new Error(key + ' -> ' + err);
          let guard = 0; while(G.fx && guard++ < 300) answerFx(G, eager(G.fx.prompt, rnd));
          const logN = G.log.length;
          if(!G.result && fp(G, a.u) === before && !CHOICE.some(r => r.test(key))){ if(process.env.DEBUG && key.includes(process.env.DEBUG)) console.log('DEBUG', key, JSON.stringify(G.log.slice(L0).map(l => l.msg))); const l = useless.get(key) || []; l.push(`${crew} vs ${bot} g${g}`); useless.set(key, l); }
        } else err = F.endYourTurn(G);
        if(err) throw new Error(err);
      }
      check(G); F.settle(G);
    }
  } catch(e){ bad++; console.log('FAIL', crew, 'vs', bot, e.message); }
}
// every card's PLAY operations, dealt into the hand of saved mid-game positions
import CT from '../src/data/cardtext.json';
const cardsDone = new Set(); let cardChecks = 0;
{
  const rnd = R(99);
  for(const k of Object.keys(CT)){
    if(!CT[k].some(o => /PLAY$/.test(o.t))) continue;
    for(let t = 0; t < 6 && snaps.length; t++){
      const st = snaps[Math.floor(rnd() * snaps.length)];
      const G = JSON.parse(st); let u; try { u = K.newInst(G, k, 'p'); } catch { break; } G.p.hand.push(u); G.p.actions = 3; CUR = G;
      for(const o of FX.cardOps(G, u, /PLAY$/)){
        let why; try { if(FX.opWhy(G, 'p', u, o)) continue; why = FX.opWarn(G, 'p', u, o); } catch(e){ over.set(`${K.nameOf(G, u)} #${o.i + 1}`, 'opWhy threw ' + e.message); continue; } // costs and requirements: checked elsewhere
        const key = `${K.nameOf(G, u)} #${o.i + 1}: ${o.text}`; cardsDone.add(k); cardChecks++;
        const C = JSON.parse(JSON.stringify(G)); CUR = C; const before = fp(C, u, true); K.detach(C, u); C.p.staging.push(u);
        let changed; try { const gen = FX.runOp(C, FX.newCtx(C, 'p', u), parseOp(o.text)); let r2 = gen.next(), gd = 0; while(!r2.done && gd++ < 200) r2 = gen.next(eager(r2.value, rnd)); changed = fp(C, u, true) !== before; } catch { continue; }
        if(CHOICE.some(x => x.test(key))) continue;
        if(!why && !changed){ if(process.env.DEBUG && key.includes(process.env.DEBUG)) console.log('DEBUG', key, JSON.stringify(C.log.slice(G.log.length).map(l => l.msg)), C.p.hand.length, C.p.discard.length); const l = useless.get(key) || []; l.push('dealt'); useless.set(key, l); }
        if(why && changed) over.set(key, why + ' | dealt | ' + JSON.stringify(C.log.slice(G.log.length).map(l => l.msg)));
      }
    }
  }
  console.log(`dealt: ${cardsDone.size} cards, ${cardChecks} op checks in ${snaps.length} saved positions`);
}
for(const [k, v] of useless) console.log('USELESS', k, '|', v.length, 'x', v[0]);
for(const [k, v] of over) console.log('WARNED-WRONGLY', k, '|', v);
console.log(`useless: ${tried} ops resolved (${seen.size} distinct), ${useless.size} did nothing, ${blockedN.size} warned ops checked, ${over.size} warned wrongly, ${bad} failures`);
if(useless.size || over.size || bad) process.exitCode = 1;
