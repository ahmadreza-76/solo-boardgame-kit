// Solo bot: DSL interpreter, turn sequence and clean-up (rulebook pp.28-33 + bot state cards)
import { BOT_TABLES, UTOPIAN_JOURNEY } from '../data/botTables.js';
import { TRADE_TABLE, MERCHANT_TABLE } from '../data/tradeTables.js';
import { CARDS, hasSuit, matchKey, botVP, iconCount, norm, nameIs } from './cardinfo.js';
import { clone, restore, rand, shuffle } from './util.js';
import * as H from './cardHooks.js';
import { cardOf, nameOf, tokCount, log, triggerEnd, drawUnrest, returnUnrest, refillSlot,
  takeFromMarket, exileFromMarket, breakThroughDeck, marketValue, collapse } from './core.js';
import { playerDraw, promptChoices } from './player.js';

// ---------------- DSL parsing ----------------
const cache = new Map();
export function parse(src){
  if(cache.has(src)) return cache.get(src);
  let i = 0;
  const ws = () => { while(i<src.length && /\s/.test(src[i])) i++; };
  function expr(){
    ws();
    let j = i; while(i<src.length && /[A-Za-z0-9_:|.\-+]/.test(src[i])) i++;
    const id = src.slice(j,i); ws();
    if(src[i] === '('){
      i++; const args = []; ws();
      if(src[i] === ')'){ i++; return { f:id, a:args }; }
      while(true){ args.push(expr()); ws(); if(src[i] === ','){ i++; continue; } if(src[i] === ')'){ i++; break; } throw new Error('DSL parse error in '+src+' at '+i); }
      return { f:id, a:args };
    }
    return id;
  }
  const node = expr(); cache.set(src, node); return node;
}
const keys = a => String(a).split('|');
const num = (a, d) => (a === undefined ? d : Number(a));

// ---------------- context helpers ----------------
function step(ctx, msg, hl){
  const { G } = ctx;
  const s = { msg, hl: hl || {}, card: ctx.cur || null, row: ctx.row ?? null };
  if(ctx.alt) s.alt = { i: ctx.alt.i, fails: ctx.alt.fails.slice() };
  log(G, 'bot', msg, { hl: s.hl });
  s.li = G.log.length;
  s.snap = snapshot(G);
  ctx.steps.push(s);
}
function snapshot(G){ const o = clone({ ...G, log: undefined, bt: undefined }); return o; }
function tx(ctx, fn){
  const saved = clone(ctx.G); const ns = ctx.steps.length, np = ctx.prompts.length;
  const savedMoved = ctx.moved;
  let ok = false;
  try { ok = fn(); } catch(e){ console.error(e); ok = false; }
  if(!ok){ restore(ctx.G, saved); ctx.steps.length = ns; ctx.prompts.length = np; ctx.moved = savedMoved; }
  return ok;
}
const B = ctx => ctx.G.b;
const P = ctx => ctx.G.p;
const T = G => BOT_TABLES[G.b.nation];
export function botSide(G){
  const t = T(G);
  if(t.cultist) return t[G.b.stage];
  if(t.utopian) return t.S;
  return t[G.b.side] || t.S;
}
export function botStateIcon(G){ const s = botSide(G); return s.state; }
const isEmpire = G => botStateIcon(G) === 'empire';

const RESN = { mat:'Materials', pop:'Population', progress:'Progress', goods:'Goods', x:'exhaust marker' };
const fmtRes = (r,n) => `${n} ${RESN[r]||r}`;

// --- bot card movement ---
function toDiscard(ctx, uid, why){
  const { G } = ctx; const b = G.b; const c = cardOf(G, uid);
  // Arthurians: accession goes straight to history; Martians: Reactor Explosion likewise
  if(c.gr === 'accession' && b.nation === 'Arthurians'){
    b.history.push(uid);
    step(ctx, `${c.n} (accession) is put into the bot's history.`, { uids:[uid] });
    if(!(b.quests||[]).length){ b.res.progress += 5; step(ctx, 'No impending quests remain: bot gains 5 Progress.'); }
    return;
  }
  if(c.gr === 'accession' && b.nation === 'Martians'){
    b.history.push(uid); b.res.progress *= 2;
    step(ctx, `${c.n} goes into history and the bot's Progress doubles (now ${b.res.progress}).`, { uids:[uid] });
    return;
  }
  b.discard.push(uid);
  if(c.gr === 'accession') accessionFlip(ctx, uid);
}
function accessionFlip(ctx, uid){
  const { G } = ctx; const b = G.b; const t = T(G);
  const side = botSide(G);
  if(t.cultist || t.utopian || side.flips === false || side.accNoFlip || !t.B || b.flippedByAcc) return;
  b.flippedByAcc = true;
  b.side = b.side === 'S' ? 'B' : 'S';
  step(ctx, `Accession card ${nameOf(G,uid)} entered the bot discard: the bot state card flips to its ${botSide(G).title || (botSide(G).state==='empire'?'Empire':'Barbarian')} side.`, { state:true });
}
function gainToDeck(ctx, uid, from){
  const { G } = ctx; const b = G.b;
  b.deck.push(uid);
}
function botTakeUnrest(ctx, dest){
  const u = drawUnrest(ctx.G); if(!u) return false;
  if(dest === 'discard') toDiscard(ctx, u); else gainToDeck(ctx, u);
  step(ctx, dest==='discard' ? 'Bot takes an Unrest into its discard pile.' : 'Bot takes an Unrest (on top of its deck).', { zone:'unrest' });
  react(ctx, H.botTookUnrest(ctx.G, u));
  return true;
}
function marketCandidates(G, pred){
  const out = [];
  G.m.market.forEach((uid, i) => { if(uid && pred(cardOf(G,uid), uid)) out.push({ uid, i }); });
  return out;
}
function bestMarket(G, cands){
  cands.sort((a,b) => marketValue(G,b.uid) - marketValue(G,a.uid) || tokCount(G,b.uid) - tokCount(G,a.uid) || a.i - b.i);
  return cands[0];
}
function bestOf(G, uids){
  return uids.slice().sort((a,b)=> botVP(cardOf(G,b)) - botVP(cardOf(G,a)))[0];
}
// bot acquires market slot i
function botAcquire(ctx, i, opts={}){
  const { G } = ctx; const b = G.b;
  const pool = {};
  const { uid, under, gained } = takeFromMarket(G, i, { pool });
  let resTxt = Object.entries(gained).map(([r,n])=>fmtRes(r,n)).join(', ');
  if(opts.toState){ for(const [r,n] of Object.entries(pool)){ if(r==='progress'){ b.stateTok.progress=(b.stateTok.progress||0)+n; } else b.res[r]+=n; } }
  else for(const [r,n] of Object.entries(pool)) b.res[r] += n;
  if(kokCheck(ctx, uid)) {} else if(opts.dest === 'discard') toDiscard(ctx, uid); else if(opts.dest==='play') b.play.push(uid); else gainToDeck(ctx, uid);
  if(under) gainToDeck(ctx, under);
  step(ctx, `Bot acquires ${nameOf(G,uid)} from market slot ${i+1}${resTxt?` (gaining ${resTxt}${opts.toState?' — Progress moved to the state card':''})`:''}${under?' and takes the Unrest beneath it':''}.`, { uids:[uid], slot:i });
  if(under) react(ctx, H.botTookUnrest(G, under));
  return uid;
}
function kokCheck(){ return false; }

// ---------------- interpreter ----------------
export function ev(ctx, node){
  if(typeof node === 'string') return false;
  if(node === ctx.altTarget) return altTracked(ctx, node);
  const fn = F[node.f];
  if(!fn){ console.warn('Unknown DSL fn', node.f); step(ctx, `(Unimplemented bot effect "${node.f}" skipped.)`); return false; }
  return !!fn(ctx, ...node.a);
}
const run = (ctx, n) => ev(ctx, n);
// "Do A; if unable, B; if still unable, C": remember which option ran and why the earlier ones failed,
// so the step box can show it (only for a row with one such choice whose text splits the same way)
function altTracked(ctx, node){
  const fails = [];
  for(let i = 0; i < node.a.length; i++){
    ctx.why = null; ctx.alt = { i, fails: fails.slice() };
    if(tx(ctx, () => run(ctx, node.a[i]))) return true;
    fails.push(ctx.why || null);
  }
  ctx.alt = { i: -1, fails }; return false;
}
const why = (ctx, w) => { ctx.why = w; return false; };
const KN = { civ:'Civilised', unciv:'Uncivilised', region:'Region', trib:'Tributary', fame:'Fame', any:'', gadget:'Gadget', trade:'Trade Route' };
const kn = ks => ks.map(k => KN[k] ?? k).filter(Boolean).join(' or ');
const hasOnly = (ctx, r) => `has only ${fmtRes(r, B(ctx).res[r] || 0)}`;
function findAlts(n, out = []){ if(n && typeof n === 'object'){ if(n.f === 'alt') out.push(n); for(const x of n.a || []) findAlts(x, out); } return out; }
// split a row text at "; if unable," / "; if still unable,": { pre, parts, post } or null
export function altSplit(text){
  const parts = String(text).split(/;\s*if (?:still )?unable,\s*/i);
  if(parts.length < 2) return null;
  let pre = '', post = '';
  const m = [...parts[0].matchAll(/[.!]\s+(?=[A-Z*{])/g)].pop();
  if(m){ pre = parts[0].slice(0, m.index + m[0].length); parts[0] = parts[0].slice(m.index + m[0].length); }
  const last = parts.length - 1; const e = parts[last].search(/[.!]\s+(?=[A-Z*{])/);
  if(e >= 0){ post = parts[last].slice(e + 1).trim(); parts[last] = parts[last].slice(0, e + 1); }
  return { pre, parts, post };
}

const F = {
  seq(ctx, ...xs){ let any = false; for(const x of xs){ if(ctx.G.result) break; if(run(ctx,x)) any = true; } return any; },
  seq2(ctx, ...xs){ for(const x of xs){ if(!run(ctx,x)) return false; } return true; },
  alt(ctx, ...xs){ for(const x of xs){ if(tx(ctx, () => run(ctx,x))) return true; } return false; },
  cost(ctx, c, r){
    return tx(ctx, () => { if(!run(ctx,c)) return false; return run(ctx,r); });
  },
  ifDid(ctx, a, x){ const ok = run(ctx,a); if(ok) run(ctx,x); return ok; },

  // ----- resources -----
  gain(ctx, r, n){ n = num(n,1); B(ctx).res[r] = (B(ctx).res[r]||0) + n; step(ctx, `Bot gains ${fmtRes(r,n)}.`, { res:r }); return true; },
  spend(ctx, r, n){ n = num(n,1); const b = B(ctx); if((b.res[r]||0) < n) return why(ctx, hasOnly(ctx, r)); b.res[r] -= n; step(ctx, `Bot spends ${fmtRes(r,n)}.`, { res:r }); return true; },
  convertAll(ctx, a, bb){ const b = B(ctx); const n = b.res[a]||0; if(!n) return false; b.res[a] = 0; b.res[bb] += n; step(ctx, `Bot converts all ${fmtRes(a,n)} into ${fmtRes(bb,n)}.`, { res:bb }); return true; },
  convertRate(ctx, a, k, bb){ k = num(k); const b = B(ctx); const t = Math.floor((b.res[a]||0)/k); if(!t) return false; b.res[a] -= t*k; b.res[bb] += t; step(ctx, `Bot spends ${fmtRes(a,t*k)} to gain ${fmtRes(bb,t)}.`, { res:bb }); return true; },
  gainPer(ctx, r, what){
    const b = B(ctx); const ks = keys(what); let n = 0;
    for(const uid of b.play){ const c = cardOf(ctx.G,uid); for(const k of ks){ if(['region','trade'].includes(k)) n += hasSuit(c,k)?1:0; else n += iconCount(c, k); } }
    if(!n){ step(ctx, `Bot has no ${ks.join('/')} in play: gains nothing.`); return false; }
    b.res[r] += n; step(ctx, `Bot gains ${fmtRes(r,n)} (1 per ${ks.join('/')} in play).`, { res:r }); return true;
  },
  gainPerThis(ctx, r, what){
    const c = cardOf(ctx.G, ctx.cur); let n = 0; for(const k of keys(what)) n += iconCount(c,k);
    if(!n) return false; B(ctx).res[r] += n; step(ctx, `Bot gains ${fmtRes(r,n)} from icons on ${c.n}.`, { res:r }); return true;
  },
  takeMostResources(ctx){
    const { G } = ctx; let best = null;
    G.m.market.forEach((uid,i)=>{ if(uid && tokCount(G,uid) > 0 && (!best || tokCount(G,uid) > tokCount(G,best.uid))) best = { uid, i }; });
    if(!best) return false;
    const t = G.inst[best.uid].tok; const txt = Object.entries(t).map(([r,n])=>fmtRes(r,n)).join(', ');
    for(const [r,n] of Object.entries(t)) B(ctx).res[r] += n; G.inst[best.uid].tok = {};
    step(ctx, `Bot takes all tokens (${txt}) from ${nameOf(G,best.uid)} in the market.`, { slot:best.i }); return true;
  },
  stateAdd(ctx, r, n){ n = num(n,1); const b = B(ctx); b.stateTok[r] = (b.stateTok[r]||0)+n; step(ctx, `Bot places ${fmtRes(r,n)} on its state card.`, { state:true }); return true; },
  stateMove(ctx, r, n){ n = num(n,1); const b = B(ctx); if((b.res[r]||0) < n) return why(ctx, hasOnly(ctx, r)); b.res[r]-=n; b.stateTok[r]=(b.stateTok[r]||0)+n; step(ctx, `Bot moves ${fmtRes(r,n)} to its state card.`, { state:true }); return true; },
  ifHas(ctx, r, n, x){ if((B(ctx).res[r]||0) >= num(n)) return run(ctx,x); return why(ctx, hasOnly(ctx, r)); },

  // ----- market resources -----
  // rulebook p.30: the market slot matching the rolled number (a 5 counts even when the die was set aside on Chieftain/Warlord; a 6 has no slot)
  addDie(ctx, r){ const i = (ctx.G.b.dieRoll || 0) - 1; if(i < 0 || i > 4 || !ctx.G.m.market[i]) return false; addTokM(ctx, i, r, 1); return true; },
  addSlot(ctx, k, r){ const i = num(k)-1; if(!ctx.G.m.market[i]) return false; addTokM(ctx, i, r, 1); return true; },
  addLeftmost(ctx, r){ const { G } = ctx; const i = G.m.market.findIndex(uid => uid && !(G.inst[uid].tok||{})[r]); if(i<0) return false; addTokM(ctx, i, r, 1); return true; },

  // ----- this card -----
  hist(ctx){ if(!ctx.cur || ctx.moved) return false; ctx.moved = true; B(ctx).history.push(ctx.cur); step(ctx, `${nameOf(ctx.G,ctx.cur)} goes into the bot's history.`, { uids:[ctx.cur] }); return true; },
  histUnless(ctx, name){ if(nameIs(cardOf(ctx.G,ctx.cur), norm(name.replace(/_/g,' ')))) return false; return F.hist(ctx); },
  ret(ctx){ if(!ctx.cur || ctx.moved) return false; ctx.moved = true; returnUnrest(ctx.G, ctx.cur); step(ctx, `${nameOf(ctx.G,ctx.cur)} is returned to the Unrest pile.`, { zone:'unrest' }); return true; },
  play(ctx){ if(!ctx.cur || ctx.moved) return false; ctx.moved = true; B(ctx).play.push(ctx.cur); step(ctx, `Bot plays ${nameOf(ctx.G,ctx.cur)} into its play area.`, { uids:[ctx.cur] }); return true; },
  thisToTop(ctx){ if(ctx.moved) return false; ctx.moved = true; B(ctx).deck.push(ctx.cur); step(ctx, `${nameOf(ctx.G,ctx.cur)} goes back on top of the bot deck.`); return true; },
  thisToBottom(ctx){ if(ctx.moved) return false; ctx.moved = true; B(ctx).deck.unshift(ctx.cur); step(ctx, `${nameOf(ctx.G,ctx.cur)} goes to the bottom of the bot deck.`); return true; },
  exileThis(ctx){ if(ctx.moved) return false; ctx.moved = true; ctx.G.m.exile.push(ctx.cur); step(ctx, `${nameOf(ctx.G,ctx.cur)} is exiled.`, { zone:'exile' }); return true; },
  ifThisHas(ctx, k, x){ if(keys(k).some(kk => matchKey(cardOf(ctx.G,ctx.cur), kk))) return run(ctx,x); return false; },
  ifThisIs(ctx, name, x){ if(nameIs(cardOf(ctx.G,ctx.cur), norm(String(name).replace(/_/g,' ')))) return run(ctx,x); return false; },

  // ----- bot deck / discard -----
  discard(ctx, n){
    n = num(n,1); const b = B(ctx); let d = 0;
    for(let k=0;k<n;k++){ const u = b.deck.pop(); if(!u) break; toDiscard(ctx,u); d++; step(ctx, `Bot discards the top card of its deck: ${nameOf(ctx.G,u)}.`, { uids:[u] }); }
    if(!d) step(ctx, 'Bot deck is empty: nothing to discard.');
    return d > 0;
  },
  top(ctx){
    const b = B(ctx); const u = b.deck.pop();
    if(!u){ b.res.progress += 2; step(ctx, 'Bot deck is empty: bot gains 2 Progress instead of resolving its top card.', { res:'progress' }); return true; }
    step(ctx, `Bot reveals the top card of its deck: ${nameOf(ctx.G,u)}.`, { uids:[u] });
    resolveCard(ctx, u); return true;
  },
  topDyn(ctx){
    const b = B(ctx); const u = b.dynasty.pop();
    if(!u){ b.res.progress += 2; step(ctx, 'Dynasty deck is empty: bot gains 2 Progress.', { res:'progress' }); return true; }
    step(ctx, `Bot resolves the top card of its Dynasty deck: ${nameOf(ctx.G,u)}.`, { uids:[u] });
    resolveCard(ctx, u); checkDynasty(ctx); return true;
  },
  discardDyn(ctx, n){
    n = num(n,1); const b = B(ctx); let d = 0;
    for(let k=0;k<n;k++){ const u = b.dynasty.pop(); if(!u) break; d++; step(ctx, `Bot discards the top Dynasty card: ${nameOf(ctx.G,u)}.`, { uids:[u] }); toDiscard(ctx,u); }
    checkDynasty(ctx); return d>0;
  },
  dynToHistory(ctx){ const b = B(ctx); const u = b.dynasty.pop(); if(!u) return false; b.history.push(u); step(ctx, `Top Dynasty card ${nameOf(ctx.G,u)} goes into history.`, { uids:[u] }); checkDynasty(ctx); return true; },
  dynToTop(ctx){ const b = B(ctx); const u = b.dynasty.pop(); if(!u) return false; b.deck.push(u); step(ctx, `Top Dynasty card ${nameOf(ctx.G,u)} goes on top of the bot deck.`, { uids:[u] }); checkDynasty(ctx); return true; },
  // gained cards go on top of the bot deck (rulebook p.31, Gaining Cards)
  gainDiscovery(ctx){ const b = B(ctx); const src = b.discovery || b.dynasty; const u = src.pop(); if(!u) return false; gainToDeck(ctx,u); step(ctx, `Bot gains ${nameOf(ctx.G,u)} from the ${b.discovery?'Discovery':'Dynasty'} deck (on top of its deck).`, { uids:[u] }); return true; },
  retU(ctx){ const b = B(ctx); const i = findLastIdx(b.discard, u => hasSuit(cardOf(ctx.G,u),'unrest')); if(i<0) return false; const [u] = b.discard.splice(i,1); returnUnrest(ctx.G,u); step(ctx, 'Bot returns an Unrest from its discard pile.', { zone:'unrest' }); return true; },
  retAllU(ctx){ let any=false; while(F.retU(ctx)) any=true; return any; },
  takeUnrest(ctx){ return botTakeUnrest(ctx,'deck'); },
  unrestToDiscard(ctx){ return botTakeUnrest(ctx,'discard'); },
  toHistory(ctx, k){ const b = B(ctx); const i = findLastIdx(b.discard, u => keys(k).some(kk=>matchKey(cardOf(ctx.G,u), kk))); if(i<0) return false; const [u] = b.discard.splice(i,1); b.history.push(u); step(ctx, `Bot puts ${nameOf(ctx.G,u)} from its discard into history.`, { uids:[u] }); return true; },
  discardToTop(ctx, k){ const b = B(ctx); const i = findLastIdx(b.discard, u => keys(k).some(kk=>matchKey(cardOf(ctx.G,u), kk))); if(i<0) return false; const [u] = b.discard.splice(i,1); b.deck.push(u); step(ctx, `Bot returns ${nameOf(ctx.G,u)} from its discard to the top of its deck.`, { uids:[u] }); return true; },
  discardToPlay(ctx, k){ const b = B(ctx); const i = findLastIdx(b.discard, u => keys(k).some(kk=>matchKey(cardOf(ctx.G,u), kk))); if(i<0) return false; const [u] = b.discard.splice(i,1); b.play.push(u); step(ctx, `Bot puts ${nameOf(ctx.G,u)} from its discard into play.`, { uids:[u] }); return true; },
  resolveFromDiscard(ctx, k){ const b = B(ctx); const i = findLastIdx(b.discard, u => keys(k).some(kk=>matchKey(cardOf(ctx.G,u), kk))); if(i<0) return false; const [u] = b.discard.splice(i,1); step(ctx, `Bot resolves ${nameOf(ctx.G,u)} from its discard.`, { uids:[u] }); resolveCard(ctx,u); return true; },
  discardTopToDeck(ctx){ const b = B(ctx); const u = b.discard.pop(); if(!u) return false; b.deck.push(u); step(ctx, `Bot puts ${nameOf(ctx.G,u)} from the top of its discard onto its deck.`, { uids:[u] }); return true; },
  revealDiscard(ctx, n, st){
    n = num(n); const b = B(ctx); const rev = []; for(let k=0;k<n && b.deck.length;k++) rev.push(b.deck.pop());
    if(!rev.length) return false;
    const keep = [];
    for(const u of rev){ if(matchKey(cardOf(ctx.G,u), st)){ toDiscard(ctx,u); } else keep.push(u); }
    for(let k=keep.length-1;k>=0;k--) b.deck.push(keep[k]);
    step(ctx, `Bot reveals ${rev.map(u=>nameOf(ctx.G,u)).join(', ')}; discards ${rev.length-keep.length} ${st} card(s) and returns the rest.`, { uids:rev }); return true;
  },
  reshuffleDiscard(ctx){ const b = B(ctx); b.deck = shuffle(ctx.G, [...b.deck, ...b.discard]); b.discard = []; step(ctx, 'Bot shuffles its discard pile into its deck.'); return true; },
  reshuffleWithThis(ctx){ const b = B(ctx); ctx.moved = true; b.deck = shuffle(ctx.G, [...b.deck, ...b.discard, ctx.cur]); b.discard = []; step(ctx, `Bot reshuffles its discard and ${nameOf(ctx.G,ctx.cur)} into its deck.`); return true; },
  ifDeckAtLeast(ctx, n, x){ if(B(ctx).deck.length >= num(n)) return run(ctx,x); return false; },
  flipState(ctx){ const b = B(ctx); b.side = b.side === 'S' ? 'B' : 'S'; step(ctx, `Bot state card flips to ${botSide(ctx.G).title || botSide(ctx.G).state}.`, { state:true }); return true; },

  // ----- play area -----
  abandon(ctx, n){
    n = num(n,1); const b = B(ctx); const regs = b.play.filter(u => hasSuit(cardOf(ctx.G,u),'region'));
    if(regs.length < n) return why(ctx, `has only ${regs.length} Region${regs.length === 1 ? '' : 's'} in play`);
    for(let k=0;k<n;k++){ const u = lastWhere(b.play, u => hasSuit(cardOf(ctx.G,u),'region')); b.play.splice(b.play.lastIndexOf(u),1); b.discard.push(u); step(ctx, `Bot abandons ${nameOf(ctx.G,u)}.`, { uids:[u] }); }
    return true;
  },
  abandonType(ctx, icon, n){
    n = num(n,1); const b = B(ctx); const pred = u => hasSuit(cardOf(ctx.G,u),'region') && matchKey(cardOf(ctx.G,u), icon);
    if(b.play.filter(pred).length < n) return false;
    for(let k=0;k<n;k++){ const u = lastWhere(b.play, pred); b.play.splice(b.play.lastIndexOf(u),1); b.discard.push(u); step(ctx, `Bot abandons ${nameOf(ctx.G,u)}.`, { uids:[u] }); }
    return true;
  },
  regionToHistory(ctx){ const b = B(ctx); const u = lastWhere(b.play, u => hasSuit(cardOf(ctx.G,u),'region')); if(!u) return false; b.play.splice(b.play.lastIndexOf(u),1); b.history.push(u); step(ctx, `Bot puts ${nameOf(ctx.G,u)} from play into history.`, { uids:[u] }); return true; },
  ifRegions(ctx, n, x){ if(B(ctx).play.filter(u=>hasSuit(cardOf(ctx.G,u),'region')).length >= num(n)) return run(ctx,x); return false; },

  // ----- market -----
  exile(ctx){
    const { G } = ctx; const i = G.m.market.findIndex(uid => uid && tokCount(G,uid) === 0);
    if(i < 0){ step(ctx, 'Every market card has tokens: the bot does not exile.'); return false; }
    const n = nameOf(G, G.m.market[i]); exileFromMarket(G, i); step(ctx, `Bot exiles ${n} from market slot ${i+1}.`, { slot:i, zone:'exile' }); return true;
  },
  acq(ctx, k){ return acquire(ctx, keys(k)); },
  acqEx(ctx, k){ return acquire(ctx, keys(k), { exile:true }); },
  acqFromExile(ctx, k){ return acquire(ctx, keys(k), { exileOnly:true }); },
  acqToState(ctx, k){ return acquire(ctx, keys(k), { toState:true }); },
  acqWith(ctx, r, n){ n = num(n,1); return acquire(ctx, ['any'], { filter: uid => (ctx.G.inst[uid].tok[r]||0) >= n }); },
  acqTokens(ctx, n){ n = num(n,1); return acquire(ctx, ['any'], { filter: uid => tokCount(ctx.G,uid) >= n }); },
  acqSlots(ctx, ...ss){ const slots = ss.map(s=>num(s)-1); return acquire(ctx, ['any'], { slots }); },
  bt(ctx, k){ return breakThrough(ctx, keys(k)); },
  btPlay(ctx, k){ return breakThrough(ctx, keys(k), { dest:'play' }); },
  btToDiscard(ctx, k){ return breakThrough(ctx, keys(k), { dest:'discard' }); },
  btResolve(ctx, k){ return breakThrough(ctx, keys(k), { dest:'resolve' }); },
  btWith(ctx, r){ return breakThrough(ctx, ['any'], { filter: uid => (ctx.G.inst[uid].tok[r]||0) > 0, marketOnly:true }); },
  btExHist(ctx, k){
    const { G } = ctx; const ks = keys(k); const c = G.m.exile.filter(u => ks.some(kk=>matchKey(cardOf(G,u),kk)));
    if(!c.length) return false; const u = bestOf(G, c); G.m.exile.splice(G.m.exile.indexOf(u),1); B(ctx).history.push(u);
    step(ctx, `Bot breaks through for ${nameOf(G,u)} from exile and puts it into history.`, { uids:[u] }); return true;
  },
  fame(ctx){ return gainFame(ctx, 'deck'); },
  // Seafaring Explorers: gain the top Fame card and resolve it
  fameResolve(ctx){ const { G } = ctx; if(!G.m.fame.length) return gainFame(ctx, 'deck'); const u = G.m.fame.pop(); step(ctx, `Bot gains the top Fame card (${nameOf(G,u)}) and resolves it.`, { uids:[u], zone:'fame' }); resolveCard(ctx, u); return true; },
  fameToDiscard(ctx){ return gainFame(ctx, 'discard'); },
  ifFameEmpty(ctx, x){ if(ctx.G.m.fame.length === 0) return run(ctx,x); return false; },
  fameTopToBottom(ctx){ const f = ctx.G.m.fame; if(f.length < 2) return false; f.unshift(f.pop()); step(ctx, 'Bot moves the top Fame card to the bottom of the Fame deck (above King of Kings).'); return true; },
  sassFame(ctx){
    const { G } = ctx;
    if(!G.m.exile.some(u => hasSuit(cardOf(G,u),'fame'))){
      const u = G.m.fame.pop(); if(!u) return false; G.m.exile.push(u); step(ctx, `Bot exiles the top Fame card (${nameOf(G,u)}).`, { zone:'exile' }); return true;
    }
    const a = breakThrough(ctx, ['trib']); prompt(ctx, { type:'abandon', filter:'region|city|metro', attack:true, text:'You abandon a Region/City/Metropolis.' }); return a || true;
  },
  ifGadgetInMarket(ctx, x){ if(ctx.G.m.market.some(u => u && hasSuit(cardOf(ctx.G,u),'gadget'))) return run(ctx,x); return false; },
  swapThisIfNoGadget(ctx){
    const { G } = ctx; if(G.m.market.some(u => u && hasSuit(cardOf(G,u),'gadget'))) return false;
    return swapGadget(ctx, ctx.cur, true);
  },
  discardSwapGadget(ctx){
    const b = B(ctx); const u = b.deck.pop(); if(!u) return false;
    step(ctx, `Bot discards the top card of its deck: ${nameOf(ctx.G,u)}.`, { uids:[u] });
    if(hasSuit(cardOf(ctx.G,u),'gadget')){ if(!swapGadget(ctx, u, false)) toDiscard(ctx,u); } else toDiscard(ctx,u);
    return true;
  },

  // ----- trade -----
  trade(ctx){ if(ctx.moved) return false; ctx.moved = true; B(ctx).play.push(ctx.cur); step(ctx, `Bot plays ${nameOf(ctx.G,ctx.cur)} and triggers its Commerce effect.`, { uids:[ctx.cur] }); commerce(ctx, ctx.cur, 'bot'); return true; },
  tradekw(ctx){ return botTrade(ctx); },
  profits(ctx){
    const { G } = ctx; const b = B(ctx); let any = false;
    for(const u of b.play.slice().reverse()){
      if(!hasSuit(cardOf(G,u),'trade') || (G.inst[u].tok.goods||0) < 3) continue;
      any = true; b.res.goods += G.inst[u].tok.goods; G.inst[u].tok = {};
      step(ctx, `Bot resolves the Profit of ${nameOf(G,u)} (gains 3 Goods).`, { uids:[u] });
      const row = tradeRow(G,u); const save = ctx.cur; ctx.cur = u;
      if(row) run(ctx, parse(row[4]));
      ctx.cur = save;
      b.play.splice(b.play.indexOf(u),1); b.history.push(u); step(ctx, `${nameOf(G,u)} goes into the bot's history.`);
    }
    return any;
  },
  flipMerchant(ctx){ B(ctx).merchant = 'empire'; step(ctx, 'Bot flips its Merchants card to Merchant Empire.', { state:true }); return true; },
  ifNoTradeInPlay(ctx, x){ const { G } = ctx; const any = [...G.b.play, ...G.p.play].some(u => hasSuit(cardOf(G,u),'trade')); if(!any) return run(ctx,x); return false; },
  ownerMayDraw(ctx){ if(ctx.tradeOwner === 'player') prompt(ctx, { type:'mayDraw', text:'You MAY draw a card (Welcoming).' }); else F.discard(ctx,1); return true; },
  topMain(ctx){
    const { G } = ctx; const u = G.m.main.pop(); if(!u) return false;
    step(ctx, `Bot resolves the top card of the Main deck: ${nameOf(G,u)}.`, { uids:[u] });
    const zero = botVP(cardOf(G,u)) === 0;
    resolveCard(ctx, u);
    if(zero) F.gain(ctx,'progress',1);
    if(G.m.main.length === 0) triggerEnd(G,'the Main deck is empty');
    return true;
  },

  // ----- nation specific -----
  patolli(ctx){
    const { G } = ctx; const u = G.m.main.pop(); if(!u) return false;
    if(cardOf(G,u).ip){ G.m.exile.push(u); B(ctx).res.goods += 1; step(ctx, `Patolli reveals ${nameOf(G,u)} (in-play): exiled, bot gains 1 Goods.`, { uids:[u] }); }
    else { toDiscard(ctx,u); step(ctx, `Patolli reveals ${nameOf(G,u)}: it goes into the bot discard with an Unrest.`, { uids:[u] }); botTakeUnrest(ctx,'discard'); }
    if(G.m.main.length === 0) triggerEnd(G,'the Main deck is empty');
    return true;
  },
  headpiece(ctx){ const b = B(ctx); const u = (b.headpieces||[]).pop(); if(!u) return false; b.deck.push(u); step(ctx, 'Bot puts a set-aside Headpiece on top of its deck.', { uids:[u] }); return true; },
  exileQuest(ctx){ const b = B(ctx); const q = b.quests||[]; const u = q[q.length-1]; if(!u || nameIs(cardOf(ctx.G,u),'graal')) return false; q.pop(); ctx.G.m.exile.push(u); step(ctx, `Bot exiles the impending quest ${nameOf(ctx.G,u)}.`, { uids:[u] }); return true; },
  gainQuest(ctx){ const b = B(ctx); const u = (b.quests||[]).pop(); if(!u) return false; b.deck.push(u); step(ctx, `Bot gains the impending quest ${nameOf(ctx.G,u)} (on top of its deck).`, { uids:[u] }); return true; },
  ancientAstronauts(ctx){
    const b = B(ctx); const n = b.play.filter(u=>hasSuit(cardOf(ctx.G,u),'region')).length;
    if(n) { b.res.pop += n; step(ctx, `Bot gains ${fmtRes('pop',n)} (1 per Region in play).`, { res:'pop' }); }
    if(n <= 1) F.acq(ctx,'region'); else prompt(ctx, { type:'mayDraw', text:'You MAY draw a card.' });
    return true;
  },
  sagas(ctx){ const b = B(ctx); const u = b.deck.pop(); if(!u) return false; if(cardOf(ctx.G,u).ip){ b.history.push(u); b.res.progress++; step(ctx, `Sagas reveals ${nameOf(ctx.G,u)} (in-play): into history, bot gains 1 Progress.`, { uids:[u] }); } else { toDiscard(ctx,u); step(ctx, `Sagas reveals ${nameOf(ctx.G,u)}: discarded.`, { uids:[u] }); } return true; },
  vikingFame(ctx){ const b = B(ctx); const n = [...b.discard, ...b.history].filter(u=>hasSuit(cardOf(ctx.G,u),'unciv')).length; if(!n) return false; b.res.progress += n; step(ctx, `Bot gains ${fmtRes('progress',n)} (1 per Uncivilised card in discard and history).`, { res:'progress' }); return true; },
  nomadsS(ctx){
    const b = B(ctx); let n = 0; for(const u of b.play){ const c = cardOf(ctx.G,u); n += iconCount(c,'production')+iconCount(c,'fertile')+iconCount(c,'river'); }
    if(n){ b.res.mat += n; step(ctx, `Bot gains ${fmtRes('mat',n)} (production/fertile/river icons in play).`, { res:'mat' }); }
    else F.bt(ctx,'region');
    if(n <= 2) F.discard(ctx,1);
    return true;
  },
  nomadsB(ctx){
    F.discard(ctx,1); const b = B(ctx); const n = b.play.filter(u=>hasSuit(cardOf(ctx.G,u),'region')).length;
    if(n){ b.res.pop += n; step(ctx, `Bot gains ${fmtRes('pop',n)} (1 per Region in play).`, { res:'pop' }); }
    if(n <= 1) F.top(ctx);
    return true;
  },
  utoInplay(ctx){
    const { G } = ctx; const b = B(ctx);
    const noScroll = !b.discard.some(u => matchKey(cardOf(G,u),'scroll'));
    if(noScroll && tx(ctx, () => F.acq(ctx,'civ|unciv') && (F.hist(ctx) || true))) return true;
    return tx(ctx, () => {
      if(!F.discardToTop(ctx,'scroll')) return false; F.gain(ctx,'progress',1); F.gain(ctx,'pop',1);
      tx(ctx, () => F.toHistory(ctx,'scroll') && F.acq(ctx,'trib|civ|unciv|region')); return true;
    });
  },
  revealTopRegion(ctx){
    const b = B(ctx); const u = b.deck.pop(); if(!u) return false;
    if(hasSuit(cardOf(ctx.G,u),'region')){ step(ctx, `Bot reveals ${nameOf(ctx.G,u)} (Region) and resolves it.`, { uids:[u] }); resolveCard(ctx,u); }
    else { toDiscard(ctx,u); step(ctx, `Bot reveals ${nameOf(ctx.G,u)}: discarded.`, { uids:[u] }); F.acq(ctx,'trib|civ|unciv|region'); }
    return true;
  },
  revealTopInplay(ctx){
    const b = B(ctx); const u = b.deck.pop(); if(!u) return false;
    if(cardOf(ctx.G,u).ip){ b.res.progress += 2; toDiscard(ctx,u); step(ctx, `Bot reveals ${nameOf(ctx.G,u)} (in-play): gains 2 Progress and discards it.`, { uids:[u], res:'progress' }); }
    else { step(ctx, `Bot reveals ${nameOf(ctx.G,u)} and resolves it.`, { uids:[u] }); resolveCard(ctx,u); }
    return true;
  },
  revealMainRegion(ctx){
    const { G } = ctx; const u = G.m.main.pop(); if(!u) return false;
    if(hasSuit(cardOf(G,u),'region')){ step(ctx, `Bot reveals ${nameOf(G,u)} from the Main deck (Region) and resolves it.`, { uids:[u] }); resolveCard(ctx,u); }
    else { B(ctx).history.push(u); step(ctx, `Bot reveals ${nameOf(G,u)} from the Main deck and puts it into history.`, { uids:[u] }); }
    if(G.m.main.length === 0) triggerEnd(G,'the Main deck is empty');
    return true;
  },
  ifExplorersInDiscard(ctx, x){ if(B(ctx).discard.some(u => nameIs(cardOf(ctx.G,u),'explorers'))) return run(ctx,x); return false; },
  ifPlayerHasRegion(ctx, x){ if(P(ctx).play.some(u => hasSuit(cardOf(ctx.G,u),'region'))) return run(ctx,x); return false; },
  ifPlayerEmpire(ctx, x){ if(P(ctx).state === 'empire') return run(ctx,x); return false; },

  // ----- effects on the player (bold text) -----
  steal(ctx, r, n){ n = num(n,1); if(!(P(ctx).res[r] > 0)) return why(ctx, `you have no ${RESN[r]||r}`); return attackPrompt(ctx, { type:'steal', res:r, n, text:`The bot steals ${fmtRes(r,n)} from you.` }); },
  youTake(ctx){ if(!ctx.G.m.unrest.length) return why(ctx, 'the Unrest pile is empty'); return attackPrompt(ctx, { type:'takeUnrest', text:'You take an Unrest.' }); },
  youGain(ctx, r, n){ n = num(n,1); P(ctx).res[r] += n; step(ctx, `You gain ${fmtRes(r,n)}.`, { pres:r }); return true; },
  youMayDraw(ctx){ prompt(ctx, { type:'mayDraw', text:'You MAY draw a card.' }); return true; },
  youDiscard(ctx, n){ n = num(n,1); if(!P(ctx).hand.length) return why(ctx, 'you have no cards in hand'); return attackPrompt(ctx, { type:'discard', n, text:`You discard ${n} card${n>1?'s':''}.` }); },
  youRecall(ctx, f){ if(!promptChoices(ctx.G, { type:'recall', filter: f || 'region' }).length) return why(ctx, `you have no ${f==='inplay'?'card in play':'Region'} to recall`); return attackPrompt(ctx, { type:'recall', filter: f || 'region', text:`You recall a ${f==='inplay'?'card in play':'Region'}.` }); },
  youAbandon(ctx, f){ if(!promptChoices(ctx.G, { type:'abandon', filter: f || 'region' }).length) return why(ctx, `you have no ${f==='inplay'?'card in play':'Region'} to abandon`); return attackPrompt(ctx, { type:'abandon', filter: f || 'region', text:`You abandon a ${f==='inplay'?'card in play':'Region'}.` }); },
  youMayReturn(ctx){ prompt(ctx, { type:'mayReturn', text:'You MAY return an Unrest.' }); return true; },
  youChooseRecallOrTake(ctx){ return attackPrompt(ctx, { type:'choose', options:[{ type:'recall', filter:'inplay', text:'Recall a card in play' }, { type:'takeUnrest', text:'Take an Unrest' }], text:'Choose: recall a card in play OR take an Unrest.' }); },
  youChooseDrawOrReturn(ctx){ prompt(ctx, { type:'choose', options:[{ type:'draw', text:'Draw a card' }, { type:'mayReturn', text:'Return an Unrest' }], text:'Choose: draw a card OR return an Unrest.' }); return true; },
};
F.card = () => false;

function findLastIdx(arr, pred){ for(let i=arr.length-1;i>=0;i--) if(pred(arr[i])) return i; return -1; }
function lastWhere(arr, pred){ const i = findLastIdx(arr,pred); return i<0 ? null : arr[i]; }
function addTokM(ctx, i, r, n){ const { G } = ctx; const uid = G.m.market[i]; const t = G.inst[uid].tok; t[r] = (t[r]||0)+n; step(ctx, `Bot adds ${fmtRes(r,n)} to ${nameOf(G,uid)} (market slot ${i+1}).`, { slot:i }); }
function checkDynasty(ctx){ const b = ctx.G.b; if(b.dynasty && b.dynasty.length === 0 && !T(ctx.G).cultist && !T(ctx.G).utopian) triggerEnd(ctx.G, 'the bot\'s Dynasty deck is empty'); }

// a card of yours reacts to what the bot just did (see cardHooks.js): ask you
function react(ctx, p){ if(p) prompt(ctx, p); }
function prompt(ctx, p){ ctx.prompts.push({ ...p, from: ctx.cur ? nameOf(ctx.G, ctx.cur) : 'bot' }); step(ctx, `➜ ${p.text}`, { you:true }); }
function attackPrompt(ctx, p){ prompt(ctx, { ...p, attack:true }); return true; }

function acquire(ctx, ks, o={}){
  const { G } = ctx;
  const pred = (c, uid) => ks.some(k => matchKey(c,k)) && (!o.filter || o.filter(uid)) && (!o.slots || o.slots.includes(G.m.market.indexOf(uid)));
  const cands = o.exileOnly ? [] : marketCandidates(G, pred);
  const exC = (o.exile || o.exileOnly) ? G.m.exile.filter(u => ks.some(k=>matchKey(cardOf(G,u),k))) : [];
  const bm = cands.length ? bestMarket(G, cands) : null;
  const be = exC.length ? bestOf(G, exC) : null;
  if(!bm && !be){ const w = kn(ks); return why(ctx, o.filter || o.slots ? 'no card in the market qualifies' : `no ${w ? w + ' card' : 'card'} in the market${o.exile ? ' or exile' : ''}`); }
  if(be && (!bm || botVP(cardOf(G,be)) > marketValue(G,bm.uid))){
    G.m.exile.splice(G.m.exile.indexOf(be),1); gainToDeck(ctx, be);
    let msg = `Bot acquires ${nameOf(G,be)} from exile`;
    let took = null; if(!hasSuit(cardOf(G,be),'region')){ took = drawUnrest(G); if(took){ gainToDeck(ctx,took); msg += ' and takes an Unrest'; } }
    step(ctx, msg+'.', { uids:[be], zone:'exile' }); react(ctx, H.botTookUnrest(G, took)); return true;
  }
  const uid = G.m.market[bm.i];
  if(hasSuit(cardOf(G,uid),'fame')){}
  botAcquire(ctx, bm.i, { toState:o.toState });
  return true;
}
function breakThrough(ctx, ks, o={}){
  const { G } = ctx; const b = B(ctx);
  const pred = (c, uid) => ks.some(k => matchKey(c,k)) && (!o.filter || o.filter(uid));
  const cands = marketCandidates(G, pred);
  let uid = null, src = '';
  if(cands.length){
    const bm = bestMarket(G, cands); const pool = {};
    const r = takeFromMarket(G, bm.i, { pool, unrest:'return' });
    for(const [k,n] of Object.entries(pool)) b.res[k] += n;
    uid = r.uid; src = `market slot ${bm.i+1}${Object.keys(r.gained).length?` (gaining ${Object.entries(r.gained).map(([k,n])=>fmtRes(k,n)).join(', ')})`:''}`;
  } else {
    if(o.marketOnly) return false;
    for(const k of ks){ if(k==='any') continue; const r = breakThroughDeck(G, k); if(r){ uid = r.uid; src = r.from; break; } }
    if(!uid){ b.res.progress += 2; step(ctx, `Bot breaks through for ${ks.join('/')} but finds none: gains 2 Progress instead.`, { res:'progress' }); return true; }
  }
  const n = nameOf(G,uid);
  if(o.dest === 'play'){ b.play.push(uid); step(ctx, `Bot breaks through for ${n} (${src}) and puts it into play.`, { uids:[uid] }); }
  else if(o.dest === 'discard'){ toDiscard(ctx, uid); step(ctx, `Bot breaks through for ${n} (${src}) into its discard.`, { uids:[uid] }); }
  else if(o.dest === 'resolve'){ step(ctx, `Bot breaks through for ${n} (${src}) and resolves it.`, { uids:[uid] }); resolveCard(ctx, uid); }
  else { gainToDeck(ctx, uid); step(ctx, `Bot breaks through for ${n} (${src}).`, { uids:[uid] }); }
  return true;
}
function gainFame(ctx, dest){
  const { G } = ctx; const b = B(ctx);
  if(G.m.fame.length){
    const u = G.m.fame.pop();
    if(dest === 'discard') toDiscard(ctx,u); else gainToDeck(ctx,u);
    step(ctx, `Bot gains the top Fame card: ${nameOf(G,u)}.`, { uids:[u], zone:'fame' }); return true;
  }
  // King of Kings
  if(b.kok || !G.m.kok) { step(ctx, 'The bot would gain King of Kings again: nothing happens.'); return false; }
  b.kok = true;
  if(isEmpire(G)){
    b.res.progress += 3; step(ctx, 'Bot would gain King of Kings while an Empire: it gains 3 Progress…', { res:'progress', zone:'fame' });
    const d = b.dynasty && b.dynasty.pop(); if(d){ b.deck.push(d); step(ctx, `…and draws ${nameOf(G,d)} from its Dynasty deck onto its deck.`, { uids:[d] }); }
    triggerEnd(G, 'the bot gained King of Kings');
  } else { b.res.progress += 6; step(ctx, 'Bot would gain King of Kings while Barbarian: it gains 6 Progress.', { res:'progress', zone:'fame' }); triggerEnd(G, 'the bot gained King of Kings'); }
  G.m.kokSide = G.m.kokSide === 'A' ? 'B' : 'A';
  return true;
}
function swapGadget(ctx, uid, isThis){
  const { G } = ctx; const c = cardOf(G,uid); const ss = (c.su||[]).filter(s=>s!=='gadget');
  const cands = marketCandidates(G, (mc, mu) => ss.some(s => hasSuit(mc,s)));
  if(!cands.length) return false;
  const bm = bestMarket(G, cands); const old = G.m.market[bm.i]; const oi = G.inst[old];
  G.inst[uid].tok = oi.tok; oi.tok = {};
  if(oi.under){ returnUnrest(G, oi.under); delete oi.under; }
  G.m.market[bm.i] = uid;
  if(!hasSuit(c,'region')){ const u = drawUnrest(G); if(u) G.inst[uid].under = u; }
  if(isThis) ctx.moved = true;
  toDiscard(ctx, old);
  step(ctx, `Bot swaps ${c.n} into market slot ${bm.i+1}, taking ${nameOf(G,old)} into its discard.`, { slot:bm.i, uids:[old] });
  return true;
}
function tradeRow(G, uid){
  const c = cardOf(G,uid); const n = norm(c.n);
  return TRADE_TABLE.find(r => n.startsWith(norm(r[0]))) || null;
}
function commerce(ctx, uid, owner){
  const row = tradeRow(ctx.G, uid);
  if(!row){ step(ctx, `(No bot Commerce entry for ${nameOf(ctx.G,uid)}.)`); return false; }
  const save = { cur: ctx.cur, moved: ctx.moved, owner: ctx.tradeOwner }; ctx.cur = uid; ctx.moved = true; ctx.tradeOwner = owner;
  step(ctx, `Commerce (${row[0]}): ${row[1].replace(/\*\*/g,'').replace(/\{(\w+)\}/g,'$1')}`, { uids:[uid], trade:row[0] });
  const ok = run(ctx, parse(row[2]));
  ctx.cur = save.cur; ctx.moved = save.moved; ctx.tradeOwner = save.owner;
  return ok;
}
// Bot Trade keyword (rulebook p.31): Goods always come from the Supply. Trading with your Trade Route gains the bot 1 Goods;
// with none available it spends 1 Progress, if able, to gain 1 Goods.
function botTrade(ctx){
  const { G } = ctx; const b = B(ctx);
  const order = u => { const r = tradeRow(G,u); return r ? TRADE_TABLE.indexOf(r) : 99; };
  const cands = [];
  for(const u of G.p.play) if(hasSuit(cardOf(G,u),'trade') && (G.inst[u].tok.goods||0) < 3) cands.push({ u, own:false });
  for(const u of b.play) if(hasSuit(cardOf(G,u),'trade') && (G.inst[u].tok.goods||0) < 3) cands.push({ u, own:true });
  if(!cands.length){
    if(b.res.progress > 0){ b.res.progress--; b.res.goods++; step(ctx, 'Bot trades: no Trade Route available, so it spends 1 Progress to gain 1 Goods.', { res:'goods' }); return true; }
    return false;
  }
  cands.sort((a,c) => (G.inst[c.u].tok.goods||0) - (G.inst[a.u].tok.goods||0) || (c.own - a.own) || order(a.u) - order(c.u));
  const { u, own } = cands[0];
  const t = G.inst[u].tok; t.goods = (t.goods||0) + 1;
  if(own){ step(ctx, `Bot trades with its own ${nameOf(G,u)}, adding 1 Goods from the Supply onto it.`, { uids:[u] }); commerce(ctx, u, 'bot'); }
  else { b.res.goods++; step(ctx, `Bot trades with YOUR ${nameOf(G,u)}: adds 1 Goods to it and gains 1 Goods.`, { uids:[u], res:'goods' }); commerce(ctx, u, 'player'); }
  return true;
}

// ---------------- resolving a bot card ----------------
export function matchRows(G, uid){
  const side = botSide(G); const c = cardOf(G,uid); const out = [];
  side.rows.forEach((r, i) => { if(r[0].split('/').some(k => matchKey(c, k))) out.push(i); });
  return out;
}
export function resolveCard(ctx, uid){
  const { G } = ctx;
  if(G.result) return;
  const save = { cur: ctx.cur, moved: ctx.moved, row: ctx.row, alt: ctx.alt, altTarget: ctx.altTarget };
  ctx.cur = uid; ctx.moved = false;
  const side = botSide(G); const rows = matchRows(G, uid);
  let done = false;
  for(const ri of rows){
    const r = side.rows[ri];
    ctx.row = ri;
    const label = r[0].split('/').map(k=>k.startsWith('Name:')?k.slice(5):k).join(' / ');
    const tree = parse(r[2]); const alts = findAlts(tree); const sp = altSplit(r[1]);
    ctx.altTarget = alts.length === 1 && sp && sp.parts.length === alts[0].a.length ? alts[0] : null; ctx.alt = null;
    const ok = tx(ctx, () => {
      step(ctx, `${nameOf(G,uid)} matches row “${label}”.`, { uids:[uid], row:ri });
      return run(ctx, tree);
    });
    if(ok){ done = true; break; }
  }
  if(!done){ ctx.row = null; ctx.alt = null; step(ctx, `No effect of ${nameOf(G,uid)} could be resolved.`, { uids:[uid] }); }
  if(!ctx.moved){ toDiscard(ctx, uid); step(ctx, `${nameOf(G,uid)} is placed in the bot discard pile.`, { uids:[uid] }); }
  ctx.cur = save.cur; ctx.moved = save.moved; ctx.row = save.row; ctx.alt = save.alt; ctx.altTarget = save.altTarget;
}

// ---------------- bot turn ----------------
export function startBotTurn(G){
  const b = G.b;
  const q = ['roll'];
  for(let i=0;i<b.nSlots;i++) q.push('slot:'+i);
  if(G.opts.trade) q.push('merchant');
  q.push('cleanup');
  G.bt = { queue: q, prompts: [] };
  G.phase = 'bot';
  log(G, 'sys', `— Round ${G.round}: ${b.nation} bot's turn —`);
}
export function botNextTask(G){
  const ctx = { G, steps: [], prompts: [], cur: null, moved: false, row: null };
  const task = G.bt.queue.shift();
  if(!task) return { done:true, steps:[] };
  const b = G.b;
  if(task === 'roll'){
    const d = 1 + Math.floor(rand(G)*6);
    b.dieRoll = d;
    if(d > b.nSlots){ b.die = null; step(ctx, `Bot rolls a ${d}: no such slot, the die is set aside. All slots resolve.`, { die:true }); }
    else { b.die = d-1; step(ctx, `Bot rolls a ${d}: the card in slot ${d} will not be resolved this turn.`, { die:true, bslot:d-1 }); }
  } else if(task.startsWith('slot:')){
    const i = +task.slice(5);
    if(i === b.die){ /* skip */ }
    else if(!b.slots[i]){ step(ctx, `Slot ${i+1} is empty${b.slotEx[i]?' (exhausted)':''}.`, { bslot:i }); }
    else {
      const u = b.slots[i]; b.slots[i] = null;
      ctx.cur = u; step(ctx, `Slot ${i+1}: bot reveals ${nameOf(G,u)}.`, { uids:[u], bslot:i }); ctx.cur = null;
      resolveCard(ctx, u);
      react(ctx, H.botPlayed(G, u));
    }
  } else if(task === 'merchant'){
    const tab = MERCHANT_TABLE[b.merchant || 'merchants'];
    step(ctx, `End of turn ${tab.title} effect (first applicable).`, { merchant:true });
    let ok = false;
    for(const [txt, dsl] of tab.rows){ if(tx(ctx, () => { step(ctx, `Trying: ${txt.replace(/\{(\w+)\}/g,'$1')}`); return run(ctx, parse(dsl)); })){ ok = true; break; } }
    if(!ok) step(ctx, 'No merchant effect applies.');
  } else if(task === 'cleanup'){
    botCleanup(ctx);
  }
  G.bt.prompts.push(...ctx.prompts);
  return { done: G.bt.queue.length === 0, steps: ctx.steps, task };
}

function botCleanup(ctx){
  const { G } = ctx; const b = G.b; const t = T(G);
  step(ctx, 'Bot clean-up.', { cleanup:true });
  // 1. add resource to the market card in the die slot
  if(b.die != null && b.die <= 4 && G.m.market[b.die]){
    const cl = t.cleanup || { progress:1 };
    const uid = G.m.market[b.die];
    for(const [r,n] of Object.entries(cl)){ const tk = G.inst[uid].tok; tk[r] = (tk[r]||0)+n; }
    step(ctx, `Bot adds ${Object.entries(cl).map(([r,n])=>fmtRes(r,n)).join(', ')} to ${nameOf(G,uid)} (slot ${b.die+1}).`, { slot:b.die });
  }
  // 2. move the unresolved card to slot 1
  const unresolved = b.die != null ? b.slots[b.die] : null;
  const slots = new Array(b.nSlots).fill(null);
  if(unresolved){ slots[0] = unresolved; }
  b.slots = slots; b.die = null;
  if(unresolved) step(ctx, `The unresolved card moves to slot 1.`, { bslot:0 });
  // Inuit summer/winter slot markers
  const inuit = !!t.inuit;
  const summer = inuit && b.side === 'S';
  if(inuit && !summer){ b.slotEx = b.slotEx.map(()=>0); }
  const di = ['chieftain','warlord','imperator','sovereign','overlord'].indexOf(G.opts.difficulty);
  const exFrom = di >= 3 ? 4 : 3; // slot index
  // 3/4. refill
  for(let i=0;i<b.nSlots;i++){
    if(b.slots[i]) continue;
    if(summer && i >= exFrom){ b.slotEx[i] = 1; continue; }
    if(!b.deck.length) botReshuffle(ctx);
    if(G.result) return;
    b.slots[i] = b.deck.pop() || null;
  }
  step(ctx, 'Bot refills its slots.', { bslots:true });
  if(G.opts.difficulty === 'warlord'){
    if(!b.deck.length) botReshuffle(ctx);
    const u = b.deck.pop(); if(u){ toDiscard(ctx,u); step(ctx, `Warlord: bot discards the top card of its deck (${nameOf(G,u)}).`, { uids:[u] }); }
  }
  if(inuit){ b.side = summer ? 'B' : 'S'; step(ctx, `Inuit bot: state card flips to ${summer?'Winter':'Summer'}.`, { state:true }); }
  // Cultist end of clean-up
  if(t.cultist) cultistCleanup(ctx);
}

export function botReshuffle(ctx){
  const { G } = ctx; const b = G.b; const t = T(G);
  if(t.utopian){
    utopianJourney(ctx);
    b.deck = shuffle(G, b.discard.splice(0)); step(ctx, 'Bot shuffles its discard pile into a new deck.');
    if(ctx.utoUnrest){ botTakeUnrest(ctx,'discard'); ctx.utoUnrest = false; }
    return;
  }
  if(t.cultist){
    b.deck = shuffle(G, b.discard.splice(0)); step(ctx, 'Bot shuffles its discard pile into a new deck.');
    const st = b.stage;
    if(st !== 'key') botTakeUnrest(ctx,'discard');
    if(st === 'research' || st === 'prepare') { b.stateTok.progress = (b.stateTok.progress||0)+1; step(ctx, 'Bot places 1 Progress on its state card.', { state:true }); }
    if(st === 'gathering') { b.stateTok.pop = (b.stateTok.pop||0)+1; step(ctx, 'Bot places 1 Population on its state card.', { state:true }); }
    prompt(ctx, { type:'chaos', text:'You take 1 Chaos.', attack:true });
    return;
  }
  const d = b.dynasty.pop();
  if(d){ step(ctx, `Bot deck is empty: the top Dynasty card (${nameOf(G,d)}) goes into the bot discard.`, { uids:[d] }); toDiscard(ctx, d); }
  checkDynasty(ctx);
  b.deck = shuffle(G, b.discard.splice(0));
  step(ctx, `Bot shuffles its discard pile into a new deck (${b.deck.length} cards).`);
}
function utopianJourney(ctx){
  const { G } = ctx; const b = G.b; const j = b.journey || 0; const row = UTOPIAN_JOURNEY[j];
  step(ctx, `Journey card: ${row[0]}.`, { state:true });
  if(j < 3){
    if(b.res.progress >= 5){
      b.res.progress = 0;
      if(j === 0){ b.journey = 1; step(ctx, 'Bot spends all Progress and flips Visions of Shangri-La (Path to Shangri-La).', { state:true }); F.acq(ctx,'region'); }
      else if(j === 1){ b.journey = 2; step(ctx, 'Bot spends all Progress and replaces it with Gates of Shangri-La.', { state:true }); gainFame(ctx,'deck'); }
      else { b.journey = 3; step(ctx, 'Bot spends all Progress and flips Gates of Shangri-La (Shangri-La).', { state:true }); gainFame(ctx,'deck'); }
    } else {
      if(j === 2){ b.res.pop += 1; step(ctx, 'Bot gains 1 Population.'); }
      ctx.utoUnrest = true; step(ctx, 'Not enough Progress: an Unrest will be placed in the bot discard after shuffling.');
    }
  } else {
    if(b.res.pop >= 24){ gainFame(ctx,'deck'); triggerEnd(G, 'the Utopian bot reached Shangri-La'); }
    else { b.res.pop += 2; ctx.utoUnrest = true; G.p.res.progress += 1; step(ctx, 'Bot gains 2 Population; you gain 1 Progress. An Unrest will be placed in the bot discard.', { pres:'progress' }); }
  }
}
function cultistCleanup(ctx){
  const { G } = ctx; const b = G.b; const st = b.stage; const s = b.stateTok;
  if(st === 'research'){
    if((s.progress||0) >= 5){
      let max = 0; G.m.market.forEach(u => { if(u) max = Math.max(max, tokCount(G,u)); });
      if(max > 0) G.m.market.forEach((u,i) => { if(u && tokCount(G,u) === max){ G.inst[u].tok = {}; const n = nameOf(G,u); exileFromMarket(G,i); step(ctx, `Ceremony: bot exiles ${n} (most tokens).`, { slot:i }); } });
      s.progress = 0; b.stage = 'prepare'; step(ctx, 'Bot flips its ceremony to Prepare the Ceremony.', { state:true });
    } else if(b.res.progress >= 1){ b.res.progress--; s.progress=(s.progress||0)+1; step(ctx, 'Bot moves 1 Progress to its state card.', { state:true }); }
    else { s.progress=(s.progress||0)+1; step(ctx, 'Bot places 1 Progress on its state card…', { state:true }); botTakeUnrest(ctx,'deck'); }
  } else if(st === 'prepare'){
    if((s.progress||0) >= 5){
      const ex = G.m.exile.filter(u => ['trib','civ','unciv','region'].some(k=>hasSuit(cardOf(G,u),k)));
      if(ex.length){ const u = bestOf(G, ex); G.m.exile.splice(G.m.exile.indexOf(u),1); b.deck.push(u); step(ctx, `Ceremony: bot breaks through for ${nameOf(G,u)} from exile.`, { uids:[u] }); }
      s.progress = 0; b.stage = 'gathering'; step(ctx, 'Bot replaces its state card with Ceremonial Gathering (Barbarian).', { state:true });
    } else if(b.res.progress >= 1){ b.res.progress--; s.progress=(s.progress||0)+1; step(ctx, 'Bot moves 1 Progress to its state card.', { state:true }); }
    else { s.progress=(s.progress||0)+1; step(ctx, 'Bot places 1 Progress on its state card…', { state:true }); botTakeUnrest(ctx,'deck'); }
  } else if(st === 'gathering'){
    if((s.pop||0) >= 15){
      const cor = b.history.filter(u => (cardOf(G,u).st||[]).includes('corrupted'));
      b.history = b.history.filter(u => !cor.includes(u)); b.discard.push(...cor);
      s.pop = 0; b.stage = 'key'; step(ctx, `Ceremony: ${cor.length} Corrupted card(s) move from history to discard; the state card flips to Ceremony of the Key.`, { state:true });
    } else if(b.res.pop >= 2){ b.res.pop -= 2; s.pop=(s.pop||0)+2; step(ctx, 'Bot moves 2 Population to its state card.', { state:true }); }
    else { s.pop=(s.pop||0)+1; step(ctx, 'Bot places 1 Population on its state card…', { state:true }); botTakeUnrest(ctx,'deck'); }
  } else if(st === 'key'){
    if((s.x||0) >= 13){ triggerEnd(G, 'the Cultist bot completed the Ceremony of the Key'); step(ctx, 'Ceremony of the Key complete: game end triggered!', { state:true }); }
    else if(tx(ctx, () => F.btExHist(ctx,'trib|civ|unciv|region'))){ s.x=(s.x||0)+1; step(ctx, 'Bot places an exhaust marker on its state card.', { state:true }); }
  }
}
