// Card-specific rules that the general card-text compiler (fxparse.js -> fx.js) cannot express on its own.
// Every special case for one named card lives here, grouped by the moment it reacts to, so the engine
// only has one call per moment ("a resource was gained", "a card would go into history", ...).
// To add a card: write a small block in the matching hook below, with its printed text as a comment,
// and add a check in test/cards.mjs. Nothing else in the engine needs to change.
import { hasSuit } from './cardinfo.js';
import { cardOf, nameOf, log, drawUnrest, returnUnrest } from './core.js';
import { moveCard } from './player.js';
import { passivesInPlay, unrestIn, returnUnrestFx } from './fx.js';
import { confirm } from './fxPrompts.js';
import { pickCards } from './fxPrompts.js';

// a card of yours in play (or set aside next to it) whose name starts with `name`
export function named(G, name, not){
  const p = G.p;
  for(const u of [...p.play, ...(p.etc||[])]) if(u !== not && G.inst[u] && (cardOf(G,u).n||'').startsWith(name)) return u;
  return null;
}
const hasPassive = (G, re) => re.test(passivesInPlay(G).join(' '));

// ---------------------------------------------------------------- resources
// after you gain resources (already added to your supply). `got` is { res: n } and may be changed.
export function onGain(G, got){
  const p = G.p;
  // Inuit power card A: "when you gain 3 or fewer {mat}, gain 1 additional {mat}"
  if(got.mat > 0 && got.mat <= 3 && hasPassive(G, /when you gain 3 or fewer \{mat\}, gain 1 additional \{mat\}/i)){ p.res.mat++; got.mat++; log(G,'player','Inuit power card: you gain 1 additional Materials.'); }
  // Ceremonial Gathering: "when you gain {pop}, add it here"
  const cg = got.pop > 0 && named(G, 'Ceremonial Gathering');
  if(cg){ const t = (G.inst[cg].tok ||= {}); const k = Math.min(got.pop, p.res.pop); p.res.pop -= k; t.pop = (t.pop||0) + k; log(G,'player',`Ceremonial Gathering: the ${k} Population you gained goes onto the card.`); }
}
// after you pay a cost (`plan` is what was paid)
export function* onPay(ctx, plan){
  const G = ctx.G;
  // Glass Working: "when you pay with {goods}, add them to this card instead of returning them to the supply"
  const gw = plan.goods && named(G, 'Glass Working');
  if(gw){ const t = (G.inst[gw].tok ||= {}); t.goods = (t.goods||0) + plan.goods; log(G,'player',`Glass Working: the ${plan.goods} Goods you paid go onto the card.`); }
  // Embalming: "anytime you pay {pop}, you MAY put a card from your hand into your history"
  if(plan.pop && named(G, 'Embalming') && G.p.hand.length){
    const [u] = yield* pickCards(ctx, 'Embalming: you paid Population. You MAY put a card from your hand into your history', ctx.G.p.hand, 0, 1, { noAuto:true });
    if(u){ moveCard(ctx.G, u, 'history'); log(ctx.G,'player',`Embalming: ${nameOf(ctx.G,u)} goes into your history.`); }
  }
}
// a cost you are about to pay (returns a new cost object).
// Great Wealth: "reduce all {mat} costs by 1" (owner's ruling: anything that costs Materials, anywhere)
export function matCost(G, cost){
  const c = { ...cost };
  if(c.mat > 0 && hasPassive(G, /reduce all \{mat\} costs by 1/i)) c.mat--;
  return c;
}
// extra count for "per {key}" amounts. Kumara: "treat each {fertile} you have in play as {production} when playing Islander Prosperity"
export function countBonus(G, self, key, countKey, uids){
  if(key === 'production' && self != null && /^Islander Prosperity/.test(cardOf(G, self).n || '') && named(G, 'Kumara')) return countKey(G, 'fertile', uids);
  return 0;
}

// after any card-effect step. Whakapapa: "when you put 1 or more cards into legends, you MAY pay 3 {mat} to return a {unrest}"
export function* afterOp(ctx, o){
  const G = ctx.G; const p = G.p; const cost = matCost(G, { mat:3 }).mat;
  if((p.legends || []).length > o.legendsBefore && named(G, 'Whakapapa') && p.res.mat >= cost && unrestIn(G, 'any').length
    && (yield* confirm(ctx, 'Whakapapa', `You put cards into Legends. Pay ${cost} Materials to return an Unrest?`))){
    ctx.G.p.res.mat -= cost; log(ctx.G, 'player', `Whakapapa: you pay ${cost} Materials.`); yield* returnUnrestFx(ctx, 1, 'any');
  }
}

// ---------------------------------------------------------------- moving cards
// a card would go into your history: returns where it goes instead ({ dest, opts })
export function historyDest(G, uid, opts){
  const p = G.p;
  // Oral History: "garrison it here instead (this overrides your state card's effect)"
  const oral = named(G, 'Oral History', uid);
  if(oral){ log(G,'player',`Oral History: ${nameOf(G,uid)} is garrisoned there instead of going into your history.`); return { dest:'garrison', opts:{ ...opts, host: oral } }; }
  // Inuit state card: Summer "discard it instead", Winter "discard it instead and take a {unrest}"
  if(p.nation === 'Inuit'){ if(p.state === 'barb'){ const u = drawUnrest(G); if(u){ p.hand.push(u); log(G,'player','Winter: you take an Unrest.'); } } return { dest:'discard', opts }; }
  // Vikings power card: "cards that would be placed into your history are instead discarded"
  if(p.nation === 'Vikings') return { dest:'discard', opts };
  // Atlanteans power card: "discard it instead and abandon a {inplay} if able" (asked right after the effect)
  if(p.nation === 'Atlanteans'){ (G.shortTodo ||= []).push('atlAbandon'); return { dest:'discard', opts }; }
  // Polynesians power card: "instead discard it and take a {unrest}"
  if(p.nation === 'Polynesians'){ const u = drawUnrest(G); if(u) p.hand.push(u); return { dest:'discard', opts }; }
  return { dest:'history', opts };
}
// after a card of yours moved
export function afterMove(G, uid, from, dest){
  // Atlanteans power card A: "when a card is sunk, you MAY return a card from your discard pile to the top of your deck"
  if(dest === 'flooded' && G.p.nation === 'Atlanteans') (G.shortTodo ||= []).push('atlSunk');
  // Palace of Poseidon: "if Mountain of Atlantis leaves play, sink this card"
  if(from && from.zone === 'play' && dest !== 'play' && (cardOf(G,uid).n||'').startsWith('Mountain of Atlantis')){
    const pal = named(G, 'Palace of Poseidon'); if(pal){ moveCard(G, pal, 'flooded'); log(G,'player','Mountain of Atlantis left play: Palace of Poseidon sinks.'); }
  }
}
// your state card flipped. Siku (Sea Ice): "when your state card is flipped to Summer, recall this card and gain 1 {mat}"
export function onStateFlip(G, to){
  const p = G.p; const siku = p.nation === 'Inuit' && to === 'empire' && named(G, 'Siku');
  if(siku){ moveCard(G, siku, 'hand'); p.res.mat++; log(G,'player','Summer: you recall Siku (Sea Ice) and gain 1 Materials.'); }
}

// ---------------------------------------------------------------- gaining cards
// extra choices when you acquire / break through. Epic Poetry: "when you would acquire or break through for a
// {unciv}/{civ}, you MAY instead break through for an exiled card of the same suit. If you do, recall this card."
export function extraGainOptions(G, f){
  const out = [];
  if(!f.onlyExiled && !f.mainTop && named(G, 'Epic Poetry')){
    const suits = ['unciv','civ'].filter(k => !f.keys || f.keys.includes(k));
    for(const u of G.m.exile) if(suits.some(k => hasSuit(cardOf(G,u),k))) out.push({ key:'e'+u, uid:u, label:'From exile (Epic Poetry: break through, then recall Epic Poetry)' });
  }
  return out;
}
export function onEpicPoetry(G){ const ep = named(G, 'Epic Poetry'); if(ep){ moveCard(G, ep, 'hand'); log(G,'player','Epic Poetry: you recall Epic Poetry.'); } }
// Longships: "you can acquire exiled {region} cards. When you do, gain 1 {pop}"
export function onAcquireExiled(G, uid){ if(hasSuit(cardOf(G,uid),'region') && named(G, 'Longships')){ G.p.res.pop++; log(G,'player','Longships: you gain 1 Population.'); } }

// ---------------------------------------------------------------- discarding {mask}
// Stone Heads: "when a card effect requires you to discard {mask}, you MAY instead abandon cards garrisoned here"
export function stoneHeadsGar(G){ const h = named(G, 'Stone Heads'); return h ? (G.inst[h].gar || []).slice() : []; }
export function* maskSubstitutes(ctx, need, inHand){
  const sg = stoneHeadsGar(ctx.G); if(!sg.length) return 0;
  const ab = yield* pickCards(ctx, 'Stone Heads: abandon garrisoned cards instead of discarding Masks (each one replaces 1 Mask)', sg, Math.max(0, need - inHand), Math.min(need, sg.length), { noAuto:true });
  for(const u of ab){ moveCard(ctx.G, u, 'discard'); log(ctx.G,'player',`Stone Heads: you abandon ${nameOf(ctx.G,u)} instead of discarding a Mask.`); }
  return ab.length;
}

// ---------------------------------------------------------------- the bot's turn
// Protection: "when you are affected by {attack} cards, gain 1 {goods} and you MAY draw a card"
export function onAttacked(G){
  if(!named(G, 'Protection')) return null;
  G.p.res.goods++; log(G,'player','Protection: you gain 1 Goods.');
  return { type:'mayDraw', text:'Protection: you MAY draw a card.' };
}
// Questions for you while the bot acts. Each returns a prompt ({ type:'react', ... }) or null;
// your answer is applied by applyReaction below.
export function botTookUnrest(G, unrestUid){
  // Spreading Chaos: "when another player takes a {unrest} (including via acquiring), you MAY recall this card to choose:
  // gain 1 {progress} OR gain 1 {pop} OR force that player to take a Chaos instead (return the {unrest})"
  const sc = named(G, 'Spreading Chaos'); if(!sc || !unrestUid) return null;
  const options = [{ text:'Recall it: gain 1 Progress', k:'progress' }, { text:'Recall it: gain 1 Population', k:'pop' }];
  if((G.p.chaos||[]).length) options.push({ text:'Recall it: the bot takes a Chaos instead', k:'chaos' });
  options.push({ text:'No, keep Spreading Chaos in play', k:'no' });
  return { type:'react', card:'Spreading Chaos', uid:sc, unrest:unrestUid, options, text:'The bot took an Unrest. Use Spreading Chaos?' };
}
export function botPlayed(G, uid){
  // Sharing Our Secrets: "when another player plays a {gadget}, choose: convert 1 {progress} into 1 {pop} and draw a card OR gain 1 {progress}"
  const ss = named(G, 'Sharing Our Secrets'); if(!ss || !hasSuit(cardOf(G,uid),'gadget')) return null;
  const options = [{ text:'Convert 1 Progress into 1 Population and draw a card', k:'convert', off: G.p.res.progress < 1 }, { text:'Gain 1 Progress', k:'progress' }];
  return { type:'react', card:'Sharing Our Secrets', uid:ss, options, text:`The bot played ${nameOf(G,uid)} (a Gadget). Sharing Our Secrets: choose one.` };
}
export function applyReaction(G, p, i, io){
  const P = G.p; const o = p.options[i] || p.options[p.options.length - 1];
  if(p.card === 'Spreading Chaos'){
    if(o.k === 'no') return;
    moveCard(G, p.uid, 'hand'); log(G,'player','You recall Spreading Chaos.');
    if(o.k === 'progress' || o.k === 'pop'){ P.res[o.k]++; log(G,'player',`Spreading Chaos: you gain 1 ${o.k === 'pop' ? 'Population' : 'Progress'}.`); }
    if(o.k === 'chaos'){
      const b = G.b; let done = false;
      for(const z of ['deck','discard']){ const a = b[z]; const j = a.lastIndexOf(p.unrest); if(j >= 0 && P.chaos.length){ a.splice(j, 1, P.chaos.pop()); returnUnrest(G, p.unrest); done = true; break; } }
      log(G,'player', done ? 'Spreading Chaos: the bot returns the Unrest and takes a Chaos instead.' : 'Spreading Chaos: the Unrest is no longer in the bot deck or discard pile, so nothing is swapped.');
    }
  }
  if(p.card === 'Sharing Our Secrets'){
    if(o.k === 'convert' && P.res.progress > 0){ P.res.progress--; P.res.pop++; io.draw(G, 1); log(G,'player','Sharing Our Secrets: you convert 1 Progress into 1 Population and draw a card.'); }
    else { P.res.progress++; log(G,'player','Sharing Our Secrets: you gain 1 Progress.'); }
  }
}
