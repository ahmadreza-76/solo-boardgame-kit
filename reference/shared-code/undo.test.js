// Step back at the start of a new round (owner, 2026-12-13): it must go back to before End turn (the start of the
// Clean-up), never into the Bot's turn. Played over many random games: at every End turn, answer the Clean-up and the
// Bot's turn; when the new round's first question shows (Resupply or Control step), Step back must restore the game
// exactly as it was before End turn. A Step back inside the new round (several RESUPPLYs) stays in the new round.
import { newGame, CREWS } from '../src/engine/setup.js';
import * as F from '../src/engine/flow.js';
import { answerFx, backFx, rebuild, dropLive } from '../src/engine/runner.js';
import { R, answer } from './helpers.js';
let bad = 0, hits = 0, inner = 0, reloads = 0; const ok = (c, m) => { if(!c){ bad++; console.log('FAIL', m); } };
const strip = G => JSON.stringify({ ...G, fx: null });
for(let g = 0; g < 40 && bad < 5; g++){
  const G = newGame({ sets: ['core', 'tbg', 'sc', 'promo'], crew: CREWS[g % CREWS.length], botCrew: CREWS[(g * 7 + 3) % CREWS.length] === CREWS[g % CREWS.length] ? CREWS[(g * 7 + 4) % CREWS.length] : CREWS[(g * 7 + 3) % CREWS.length], difficulty: 'commander', board: g % 2 ? 'advanced' : 'basic', seed: 100 + g });
  const rnd = R(g + 7);
  let e = F.begin(G); if(e) throw new Error(e);
  let steps = 0;
  while(!G.result && ++steps < 4000){
    if(G.fx){ answerFx(G, answer(G.fx.prompt, rnd)); continue; }
    const hand = G.p.hand.filter(u => F.playable(G, u));
    if(hand.length && rnd() < 0.5){ F.play(G, hand[0]); continue; }
    // End turn
    const before = strip(G), round = G.round;
    e = F.endYourTurn(G); if(e) throw new Error(e);
    while(G.fx && !G.result && !(G.round > round && G.active === 'p')) answerFx(G, answer(G.fx.prompt, rnd));
    if(G.fx && !G.result && G.round > round && G.fx.answers.length){
      // the new round's first question: Step back goes all the way to before End turn
      const at = G.fx.answers.length, roundAt = G.fx.roundAt;
      ok(roundAt === at, `game ${g} round ${G.round}: round start marked at ${roundAt}, answers ${at}`);
      const keep = JSON.stringify(G);
      if(g % 3 === 0){ dropLive(); rebuild(G); reloads++; } // as after a reload: the marker comes back from the replay
      ok(G.fx && G.fx.roundAt === at, `game ${g}: round start still marked after a reload (${G.fx && G.fx.roundAt})`);
      backFx(G);
      ok(!G.fx && strip(G) === before, `game ${g} round ${round}: Step back from the new round's first question went back to before End turn (fx ${G.fx && G.fx.prompt && G.fx.prompt.title}, active ${G.active}, round ${G.round})`);
      ok(G.active === 'p' && G.step === 'action' && G.round === round, `game ${g}: back in your action step of round ${round}`);
      hits++;
      // replay the same End turn from the saved state and carry on
      for(const k of Object.keys(G)) delete G[k]; Object.assign(G, JSON.parse(keep)); dropLive();
      // several answers inside the new round (RESUPPLY order): one Step back stays in the new round
      while(G.fx && G.fx.answers.length === at && !G.result) answerFx(G, answer(G.fx.prompt, rnd));
      if(G.fx && G.fx.answers.length > at && G.round > round){
        backFx(G); inner++;
        ok(G.fx && G.fx.answers.length === at && G.round > round && G.active === 'p', `game ${g}: Step back inside the new round stays there`);
      }
    }
  }
}
ok(hits >= 20, `only ${hits} new-round questions seen`);
ok(inner >= 1, 'no Step back inside a new round was tried');
console.log(`undo: ${hits} new-round Step backs (${reloads} after a reload, ${inner} inside the round), ${bad ? bad + ' FAILED' : 'all ok'}`);
if(bad) process.exit(1);
