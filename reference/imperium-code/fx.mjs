// Fuzz the card-effect interpreter: play / exhaust / solstice every card with random answers.
import { newGame } from '../src/engine/setup.js';
import { CARDS } from '../src/data/cards.js';
import { TEXT } from '../src/data/cardtext.js';
import { NATION_LIST } from '../src/engine/cardinfo.js';
import { startFx, answerFx, fxOf, backFx } from '../src/engine/fx.js';
let rs = 12345; const rnd = n => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs % n; };
function answer(pr){
  if(pr.kind === 'choose'){ const ok = pr.options.map((o,i)=>[o,i]).filter(([o])=>!o.disabled); return { i: ok.length ? ok[rnd(ok.length)][1] : 0 }; }
  if(pr.kind === 'pick'){ const k = pr.min + rnd(pr.max - pr.min + 1); const keys = pr.items.map(x=>x.key).sort(()=>rnd(3)-1).slice(0,k); return { keys }; }
  if(pr.kind === 'confirm') return { yes: rnd(3) > 0 };
  return { done:1 };
}
function G2fromBefore(b){ return b; }
let errs = 0, runs = 0, prompts = 0, manual = 0, replayBad = 0; const errList = [];
function drive(G, label, rec, replay){
  let guard = 0; let i = 0;
  while(G.fx && guard++ < 120){ prompts++; if(G.fx.prompt.kind === 'manual'){ manual++; if(process.env.MAN) console.log('MANUAL', label, G.fx.prompt.title, '::', G.fx.prompt.text); }
    const a = replay ? replay[i++] : answer(G.fx.prompt); if(rec) rec.push(a);
    answerFx(G, a);
    if(replay && G.fx && G.fx.answers.length){ const last = G.fx.answers[G.fx.answers.length-1]; backFx(G); answerFx(G, last); }
  }
  if(G.fx){ errList.push(label+': did not finish'); errs++; G.fx = null; }
}
const ids = Object.keys(CARDS).filter(id => TEXT[id] && CARDS[id].k !== 'statecard');
for(const nation of NATION_LIST){
  const G0 = newGame({ player:nation, bot: nation === 'Romans' ? 'Greeks' : 'Romans', commons:'horizons', trade:true, difficulty:'imperator', seed: 99 });
  const mine = ids.filter(id => CARDS[id].s === nation || CARDS[id].s.startsWith('commons-') || ['fame','unrest','trade'].includes(CARDS[id].s) || CARDS[id].k === 'merchant');
  for(const id of mine){
    for(const mode of ['play','exhaust','solstice']){
      const G = JSON.parse(JSON.stringify(G0));
      G.turnType = 'activate'; G.p.res = { mat:6, pop:6, progress:3, goods:2 };
      for(let i=0;i<3;i++){ const m = G.m.market.find(Boolean); }
      const uid = 'z1'; G.inst[uid] = { c:id, tok:{} };
      const fx = fxOf(G, uid);
      if(mode === 'play'){ G.p.hand.push(uid); }
      else { if(mode === 'exhaust' && !fx.exhaust) continue; if(mode === 'solstice' && !fx.solstice) continue; G.p.play.push(uid); }
      // a couple of regions in play to make things possible
      const reg = G.m.region.slice(-2); for(const r of reg){ G.m.region.splice(G.m.region.indexOf(r),1); G.p.play.push(r); }
      if(G.b){ const breg = G.m.region.slice(-1); for(const r of breg){ G.m.region.splice(G.m.region.indexOf(r),1); G.b.play.push(r); } }
      runs++;
      try {
        const before = JSON.stringify(G);
        const e = startFx(G, mode === 'play' ? { kind:'play', uid, force:true } : mode === 'exhaust' ? { kind:'exhaust', uid } : { kind:'solstice' });
        const rec = [];
        drive(G, `${CARDS[id].n} ${mode}`, rec);
        if(runs % 5 === 0){
          const G2 = JSON.parse(JSON.stringify(G0)); // rebuild same setup
          Object.assign(G2, JSON.parse(G2fromBefore(before)));
          startFx(G2, mode === 'play' ? { kind:'play', uid, force:true } : mode === 'exhaust' ? { kind:'exhaust', uid } : { kind:'solstice' });
          drive(G2, 'replay', null, rec.map(a => { const { st, ...r } = a; return r; }));
          const strip = g => JSON.stringify({ ...g, fx:null });
          if(strip(G2) !== strip(G)){ replayBad++; if(replayBad < 4) errList.push('replay mismatch ' + CARDS[id].n + ' ' + mode); }
        }
      } catch(e){ errs++; errList.push(`${nation} ${CARDS[id].n} ${mode}: ${e.stack.split('\n').slice(0,3).join(' | ')}`); }
    }
  }
}
console.log({ runs, prompts, manual, errs, replayBad });
console.log([...new Set(errList)].slice(0, 40).join('\n'));
