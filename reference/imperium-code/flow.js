// Round flow: player turn -> bot turn -> solstice -> next round / final scoring
import { log } from './core.js';
import { startBotTurn } from './bot.js';
import { scorePlayer, scoreBot, unrestCount } from './score.js';
import { cleanupReset } from './player.js';

export function endPlayerTurn(G){
  // clean-up already applied by the UI wizard
  G.turnType = null;
  if(G.practice){
    G.practiceTurns = (G.practiceTurns||0) + 1;
    if(G.practicePool <= 0 || G.practiceTurns >= 12){ finishGame(G); return; }
    G.phase = 'solstice';
    return;
  }
  startBotTurn(G);
}
export function botTurnFinished(G){
  G.bt = null;
  if(G.result) return;
  G.phase = 'solstice';
  log(G,'sys','Solstice: resolve all Solstice effects on your cards in play, your power card and state card (the bot ignores Solstice).');
}
export function solsticeDone(G){
  if(G.result) return;
  // end of round
  if(G.endTrigger){
    if(G.finalRound || G.opts.short){ finishGame(G); return; }
    G.finalRound = true;
    log(G,'sys','⚑ The final round begins now.');
  }
  G.round++;
  G.phase = 'player';
  log(G,'sys',`— Round ${G.round}${G.finalRound?' (final round)':''}: your turn —`);
}
export function finishGame(G){
  G.phase = 'over';
  if(G.result && G.result.collapse){
    // solo: Collapse means you lose, unless you are the Cultists and the Chaos pile is empty (rulebook p.31)
    const chaosWin = G.p.nation === 'Cultists' && !(G.p.chaos || []).length;
    G.result = { ...G.result, player: scorePlayer(G), bot: G.b ? scoreBot(G) : null, winner: chaosWin ? 'player' : 'bot', chaosWin, unrest: unrestCount(G) };
    if(chaosWin) log(G,'sys','The Chaos pile is empty: the Cultists win!');
    return;
  }
  const ps = scorePlayer(G);
  const bs = G.b ? scoreBot(G) : null;
  const winner = !bs ? 'player' : ps.total > bs.total ? 'player' : 'bot';
  G.result = { player: ps, bot: bs, winner };
  log(G,'sys',`Game over. You: ${ps.total} VP${bs?` · Bot: ${bs.total} VP — ${winner==='player'?'you win!':'the bot wins.'}`:''}`);
}
export { cleanupReset };
