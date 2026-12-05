import { newGame } from '../src/engine/setup.js';
import { botNextTask } from '../src/engine/bot.js';
import { endPlayerTurn, botTurnFinished, solsticeDone, finishGame } from '../src/engine/flow.js';
import { cleanupReset, cleanupDraw, playerTakeUnrest, resolveDevelopChoice } from '../src/engine/player.js';
import { NATION_LIST } from '../src/engine/cardinfo.js';
import { BOT_TABLES } from '../src/data/botTables.js';
const diffs=['chieftain','warlord','imperator','sovereign','overlord'];
let errors=0, games=0; const unknown=new Set(); const ends={};
const origWarn=console.warn; console.warn=(...a)=>{ unknown.add(a.join(' ')); };
for(const bot of Object.keys(BOT_TABLES)){
  for(const commons of ['horizons','classics','legends']){
    for(const trade of [false,true]){
      const seed = games*7919+13;
      try{
        const G = newGame({ player:'Romans', bot, commons, trade, difficulty: diffs[games%5], seed, playerSide:'B' });
        games++;
        let guard=0;
        while(G.phase!=='over' && guard++<60){
          // passive player: maybe take nothing; clean-up
          cleanupReset(G); cleanupDraw(G); if(G.pending) resolveDevelopChoice(G,null);
          endPlayerTurn(G);
          while(G.phase==='bot'){ const r=botNextTask(G); 
            // auto-answer prompts
            G.bt.prompts=[];
            if(r.done){ botTurnFinished(G); } if(G.result) break; }
          if(G.result){ finishGame(G); break; }
          solsticeDone(G);
        }
        if(G.phase!=='over') finishGame(G);
        const k = G.result.collapse?'collapse':(G.endTrigger?.reason||'none');
        ends[k]=(ends[k]||0)+1;
        if(trade && commons==='horizons') console.log(bot.padEnd(14), 'rounds',G.round,'bot',G.result.bot?.total,'player',G.result.player.total, k);
      }catch(e){ errors++; console.log('ERR',bot,commons,trade,e.stack.split('\n').slice(0,4).join(' | ')); }
    }
  }
}
console.log('games',games,'errors',errors); console.log(ends); console.log([...unknown].slice(0,20));
