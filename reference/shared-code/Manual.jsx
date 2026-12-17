// Manual adjustments: the safety net for anything the app does not do on its own.
// Opened only from the game menu (and from an effect that asks for a manual step). Every change goes in the log and can be undone.
import { S, emit, act, fxStart } from './store.js';
import { CardInst, Ic } from './Card.jsx';
import { hasSuit } from '../engine/cardinfo.js';
import { cardOf, nameOf, log, tokCount } from '../engine/core.js';
import * as PL from '../engine/player.js';
import { garrisonHosts, garrisonRule } from '../engine/garrison.js';

const RES = ['mat','pop','progress','goods'];
const RN = { mat:'Materials', pop:'Population', progress:'Progress', goods:'Goods' };
const STATES = { Inuit:[['empire','Summer'],['barb','Winter']], Polynesians:[['islebound','Isle-bound'],['seafaring','Seafaring']], Taino:[['freetribes','Free Tribes']], Martians:[['empire','Alien']], Cultists:[['empire','Empire'],['barb','Barbarian'],['corrupted','Corrupted'],['summoned','Summoned']], Atlanteans:[['empire','Empire']] };
export const stateOpts = nation => STATES[nation] || [['barb','Barbarian'],['empire','Empire']];
export const openManual = (tab) => { S.ui.modal = { type:'manual', tab: tab || 'res' }; emit(); };

// one manual change: runs as a normal undoable move and is logged as manual
const mact = (label, fn) => act(G => { const e = fn(G); if(typeof e === 'string') return e; log(G, 'sys', 'Manual: ' + label); });
const resList = G => RES.filter(r => G.opts.trade || r !== 'goods' || G.p.res.goods);

export function Manual(){
  const G = S.G; const m = S.ui.modal; const tab = m.tab || 'res';
  const set = t => { S.ui.modal = { type:'manual', tab: t }; emit(); };
  return <div class="manualbox">
    <h3>Manual adjustments</h3>
    <p class="muted small">For anything the app does not do on its own, or to fix a mistake. These changes skip card effects and the rules. Each one goes in the log and can be undone.</p>
    <div class="seg">{[['res','Resources'],['cards','Cards'],['more','More']].map(([k, l]) => <button key={k} class={tab === k ? 'on' : ''} onClick={() => set(k)}>{l}</button>)}</div>
    <div class="mt">
      {tab === 'res' && <Resources G={G} />}
      {tab === 'cards' && <Cards G={G} />}
      {tab === 'more' && <More G={G} />}
    </div>
  </div>;
}

function Step({ label, ic, v, on }){
  return <div class="mstep"><span class="ms-l">{ic && <Ic k={ic} />} {label}</span>
    <button class="btn small" aria-label={'Remove ' + label} onClick={() => on(-1)}>−</button><b>{v}</b>
    <button class="btn small" aria-label={'Add ' + label} onClick={() => on(1)}>+</button></div>;
}
const pm = d => d > 0 ? '+1' : '−1';

function Resources({ G }){
  const p = G.p; const b = G.b;
  const so = stateOpts(p.nation); const cur = so.find(s => s[0] === p.state) || so[0];
  return <div class="mgrid">
    <div><h4>You</h4>
      {resList(G).map(r => <Step key={r} label={RN[r]} ic={r} v={p.res[r]} on={d => mact(`your ${RN[r]} ${pm(d)}`, G => PL.gainRes(G, r, d))} />)}
      <Step label="Actions" ic="action" v={p.actions} on={d => mact(`actions ${pm(d)}`, G => { G.p.actions = Math.max(0, G.p.actions + d); })} />
      <Step label="Exhaust tokens" ic="exhaust" v={p.exh} on={d => mact(`exhaust tokens ${pm(d)}`, G => { G.p.exh = Math.max(0, G.p.exh + d); })} />
      <Step label="Hand size" v={p.handSize} on={d => mact(`hand size ${pm(d)}`, G => { G.p.handSize = Math.max(0, G.p.handSize + d); })} />
      {so.length > 1 && <div class="mstep"><span class="ms-l">State card: <b>{cur[1]}</b></span>
        {so.filter(s => s[0] !== cur[0]).map(([k, l]) => <button key={k} class="btn small" onClick={() => mact(`State card flipped to ${l}`, G => { G.p.state = k; })}>Flip to {l}</button>)}</div>}
    </div>
    {b && <div><h4>Bot</h4>
      {resList(G).map(r => <Step key={r} label={RN[r]} ic={r} v={b.res[r]} on={d => mact(`bot ${RN[r]} ${pm(d)}`, G => d > 0 ? PL.botGains(G, r, 1) : (G.b.res[r] ? PL.botLoses(G, r, 1) : 'The bot has none.'))} />)}
      <p class="muted small">Steal from the bot (it loses 1, you gain 1):</p>
      <div class="acts">{resList(G).map(r => <button key={r} class="btn small" disabled={!b.res[r]} onClick={() => mact(`steal 1 ${RN[r]} from the bot`, G => PL.stealFromBot(G, r, 1))}>Steal 1 <Ic k={r} /></button>)}</div>
    </div>}
  </div>;
}

// the cards you can pick, grouped by where they are
function sources(G){
  const p = G.p; const out = [];
  const add = (title, uids) => { uids = uids.filter(Boolean); if(uids.length) out.push({ title, uids }); };
  add('Your hand', p.hand);
  add('Your play area', p.play);
  add('Your power and special cards', [p.power, p.merchant && p.merchant.uid, ...p.etc]);
  add('Garrisoned', [...p.play, ...p.etc].flatMap(u => G.inst[u].gar || []));
  add('Resolving', p.resolving);
  add('Your discard pile', p.discard.slice().reverse());
  add('Your history', p.history.slice().reverse());
  add('Development area', p.dev);
  add('Nation deck', p.nationDeck.slice().sort((a, b) => nameOf(G,a).localeCompare(nameOf(G,b))));
  add('Legends', p.legends); add('Flooded pile', p.flooded);
  add('Market', G.m.market);
  add('Exile pile', G.m.exile.slice().reverse());
  if(G.b) add("Bot's Regions", G.b.play.filter(u => hasSuit(cardOf(G,u),'region')));
  return out;
}

// what can be done by hand to a card, by where it is
function cardActs(G, uid){
  const c = cardOf(G, uid); const loc = PL.locate(G, uid) || {}; const p = G.p;
  const isPower = uid === p.power; const isMerch = p.merchant && uid === p.merchant.uid;
  const L = []; const M = (label, fn) => L.push([label, fn]);
  const mv = (label, dest) => M(label, G => { PL.moveCard(G, uid, dest); log(G, 'player', `You move ${c.n} to ${PL.ZONE_LABEL[dest] || dest}.`); });
  const isUnrest = hasSuit(c,'unrest');
  if(loc.side === 'p' || isMerch){
    if(loc.zone === 'hand'){
      M('Play without effects', G => G.phase !== 'player' || G.p.actions <= 0 ? 'You need an action during your turn.' : PL.playCard(G, uid, false));
      L.push(['Garrison under…', 'garrison']);
      mv('Discard', 'discard'); mv('Put into history', 'history'); mv('Top of deck', 'deckTop');
      if(isUnrest) mv('Return to Unrest pile', 'unrest');
      if(p.nation === 'Polynesians') mv('Into Legends', 'legends');
      if(p.nation === 'Atlanteans') mv('Sink (Flooded)', 'flooded');
    } else if(loc.zone === 'play' || isPower || isMerch || loc.zone === 'etc'){
      if(!G.inst[uid].ex) M('Exhaust without effects', G => PL.exhaustCard(G, uid));
      else M('Remove exhaust token', G => { delete G.inst[uid].ex; G.p.exh++; });
      if(loc.zone === 'play'){
        if(hasSuit(c,'region') || c.ip){ mv('Recall (to hand)', 'hand'); mv('Abandon', 'discard'); }
        mv('Put into history', 'history'); mv('Exile', 'exile');
        if(hasSuit(c,'trade')) M('Move 1 Goods here (no Commerce)', G => PL.tradeOwn(G, uid));
      }
      if(isMerch) M(p.merchant.side === 'empire' ? 'Flip to Merchants' : 'Flip to Merchant Empire', G => { G.p.merchant.side = G.p.merchant.side === 'empire' ? 'merchants' : 'empire'; });
    } else if(loc.zone === 'resolving'){
      mv('Done → discard', 'discard'); mv('Done → history', 'history'); mv('Done → play area', 'play');
      mv('Back to hand', 'hand'); mv('Exile', 'exile'); L.push(['Garrison under…', 'garrison']);
    } else if(loc.zone === 'dev'){
      M('Develop without paying', G => PL.develop(G, uid));
    } else if(loc.zone === 'nationDeck'){
      mv('Add to discard', 'discard');
    } else if(loc.zone === 'garrison'){
      mv('To hand', 'hand'); mv('Discard', 'discard'); mv('Put into history', 'history'); L.push(['Garrison under another card…', 'garrison']);
    } else {
      mv('To hand', 'hand'); mv('Discard', 'discard'); mv('Put into history', 'history'); mv('Top of deck', 'deckTop'); mv('Into play area', 'play'); mv('Exile', 'exile');
      if(isUnrest) mv('Return to Unrest pile', 'unrest');
      if(loc.zone === 'discard') L.push(['Garrison under…', 'garrison']);
    }
  } else if(loc.side === 'm'){
    if(loc.zone === 'market'){
      M('Acquire', G => PL.playerAcquire(G, loc.i));
      M('Break through for it', G => PL.playerAcquire(G, loc.i, { breakThrough:true }));
      M('Exile', G => tokCount(G,uid) ? 'Cards with tokens cannot be exiled.' : PL.playerExileMarket(G, loc.i));
    } else if(loc.zone === 'exile'){
      M('Acquire from exile', G => PL.playerAcquireExile(G, uid));
      M('Break through from exile', G => PL.playerAcquireExile(G, uid, { breakThrough:true }));
    }
  } else if(loc.side === 'b' && loc.zone === 'play' && hasSuit(c,'region')){
    M('Bot abandons this', G => { PL.moveCard(G, uid, 'botDiscard'); });
    M('Bot recalls this', G => { PL.moveCard(G, uid, 'botDeck'); });
  }
  return { L, loc, tokens: (loc.side === 'p' && loc.zone === 'play') || (loc.side === 'm' && loc.zone === 'market') };
}

function Cards({ G }){
  const m = S.ui.modal; const uid = m.pick;
  const pick = u => { S.ui.modal = { ...m, pick: u, gar: false }; emit(); };
  if(!uid || !G.inst[uid]) return <div class="msrc">
    <p class="muted small">Pick a card to move it or change it.</p>
    {sources(G).map(g => <div key={g.title}><h4>{g.title} <small class="muted">({g.uids.length})</small></h4>
      <div class="cgrid">{g.uids.map(u => <CardInst key={u} G={G} uid={u} onClick={() => pick(u)} />)}</div></div>)}
  </div>;
  const c = cardOf(G, uid); const { L, loc, tokens } = cardActs(G, uid);
  const run = (label, fn) => { const e = mact(`${label}: ${c.n}`, fn); if(typeof e !== 'string' && !PL.locate(G, uid)) pick(null); };
  const tok = (r, d) => mact(`${d > 0 ? 'put 1' : 'remove 1'} ${RN[r]} ${d > 0 ? 'on' : 'from'} ${c.n}`, G => { const t = G.inst[uid].tok; t[r] = Math.max(0, (t[r]||0) + d); if(!t[r]) delete t[r]; });
  const hosts = garrisonHosts(G, uid); const gRule = garrisonRule(G, uid);
  return <div class="mpick">
    <div class="mrow"><CardInst G={G} uid={uid} /><div>
      <h4>{c.n}</h4>
      <p class="muted small">{[PL.ZONE_LABEL[loc.zone] || loc.zone, loc.side === 'b' ? 'bot' : ''].filter(Boolean).join(' · ')}</p>
      {L.length ? <div class="acts">{L.map(([label, fn]) => fn === 'garrison'
        ? <button key={label} class="btn" onClick={() => { S.ui.modal = { ...m, gar: !m.gar }; emit(); }}>{label}</button>
        : <button key={label} class="btn" onClick={() => run(label, fn)}>{label}</button>)}</div> : !tokens && <p class="muted small">Nothing to change on this card here.</p>}
      {m.gar && <div class="mt">{gRule === 'none' ? <p class="muted">This card cannot be garrisoned.</p> : <p class="muted small">Garrison under which card? Only your cards in play{gRule === 'noRegion' ? ' (not a Region: this card cannot be garrisoned in one)' : ''}.</p>}<div class="cgrid">{hosts.map(h => <CardInst key={h} G={G} uid={h} onClick={() => { run('Garrison', G => { PL.moveCard(G, uid, 'garrison', { host:h }); log(G, 'player', `You garrison ${nameOf(G,uid)} under ${nameOf(G,h)}.`); }); pick(null); }} />)}</div>
        {!hosts.length && gRule !== 'none' && <p class="muted">You have no cards in play to garrison it under.</p>}</div>}
      {tokens && <div class="mt"><p class="muted small">Resources on this card</p><div class="acts">{RES.map(r => <span key={r} class="tokedit">
        <button aria-label={`Remove 1 ${RN[r]} from the card`} onClick={() => tok(r, -1)}>−</button><Ic k={r} /><b>{(G.inst[uid].tok||{})[r] || 0}</b><button aria-label={`Put 1 ${RN[r]} on the card`} onClick={() => tok(r, 1)}>+</button></span>)}</div></div>}
      <button class="btn ghost mt" onClick={() => pick(null)}>◀ Pick another card</button>
    </div></div>
  </div>;
}

function More({ G }){
  const p = G.p; const b = G.b;
  const T = (label, fn, dis) => <button class="btn" disabled={dis} onClick={() => mact(label, fn)}>{label}</button>;
  const leave = f => () => { S.ui.modal = null; emit(); f(); };
  return <div class="tools">
    <div class="tgrp"><h4>You</h4>
      {T('Draw a card', G => { PL.playerDraw(G, 1); log(G, 'player', 'You draw a card.'); })}
      {T('Take an Unrest', G => { PL.playerTakeUnrest(G); })}
      {T('Gain the top Fame card', G => { PL.playerFame(G); })}
      {T('Reshuffle now', G => { PL.reshuffle(G, true); })}
      {T('Add the top Nation card to your discard', G => { const u = G.p.nationDeck.pop(); if(!u) return 'Your Nation deck is empty.'; G.p.discard.push(u); log(G, 'player', `You add ${nameOf(G,u)} from your Nation deck to your discard.`); if(cardOf(G,u).gr === 'accession') PL.accession(G,u); }, !p.nationDeck.length)}
      {p.nationMarker && T('Return the exhaust token from the Nation deck', G => { G.p.nationMarker = false; G.p.exh = Math.min(G.p.exhBase, G.p.exh + 1); })}
      <button class="btn" onClick={leave(() => { S.ui.modal = { type:'bt' }; emit(); })}>Break through…</button>
      {G.opts.trade && <button class="btn" onClick={leave(() => fxStart({ kind:'trade' }))}>Resolve a Trade…</button>}
    </div>
    {b && <div class="tgrp"><h4>The bot</h4>
      <p class="muted small">The bot ignores your Discard and Return effects. Resources you would put on its cards go to its pool (Resources tab).</p>
      {T('Bot takes an Unrest', G => PL.botTakesUnrest(G))}
      {T('Bot abandons a Region', G => PL.botRegionOut(G, 'abandon'))}
      {T('Bot recalls a Region', G => PL.botRegionOut(G, 'recall'))}
      {T('Bot draws (top of its deck to discard)', G => { const u = G.b.deck.pop(); if(!u) return 'The bot deck is empty.'; G.b.discard.push(u); log(G, 'player', `The bot draws: ${nameOf(G,u)} goes to its discard.`); })}
    </div>}
  </div>;
}
