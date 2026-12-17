// Card motion: cards glide between piles, hand, play areas and the market instead of jumping, and turn over when
// they come out of a face-down pile. Works by "FLIP": just before each render we note where every card and pile is
// on screen; right after the render we move each card from its old place to its new one.
//
// Cards carry data-uid (CardInst, face-down bot slots), piles carry data-zone ("p:deck", "b:discard", "m:main"...).
import { S } from './store.js';
import { CARDS } from '../engine/cardinfo.js';
import { spriteStyle } from './Card.jsx';

const FACE_DOWN = new Set(['p:deck', 'p:nationDeck', 'b:deck', 'b:dynasty', 'b:discovery', 'm:main', 'm:civ', 'm:unciv', 'm:region', 'm:fame']);
const SKIP = '.modal-bg, .modal, .pilemodal, .confirm-bg, .kw-bg, .cardzoom, .mv-ghost';
let before = null;   // { cards: Map uid -> {r, el, back}, piles: Map zone -> rect, zones: Map uid -> zone, key }
let zonesNow = new Map();

export function motionOn(){
  if(S.prefs && S.prefs.anim === false) return false;
  try { if(matchMedia('(prefers-reduced-motion: reduce)').matches) return false; } catch(e){}
  return typeof document !== 'undefined' && !!document.body && !!document.body.animate;
}

// where each card is, for the state on screen
const ZONES = {
  p: ['deck', 'hand', 'discard', 'history', 'play', 'nationDeck', 'dev'],
  b: ['deck', 'discard', 'history', 'play', 'dynasty', 'slots', 'discovery', 'quests', 'headpieces'],
  m: ['main', 'civ', 'unciv', 'region', 'fame', 'unrest', 'exile', 'market'],
};
export function zoneMap(V){
  const m = new Map();
  if(!V) return m;
  for(const side in ZONES){
    const o = V[side]; if(!o) continue;
    for(const k of ZONES[side]){ const a = o[k]; if(!Array.isArray(a)) continue;
      for(const u of a) if(u != null && u !== '') m.set(String(u), side + ':' + k); }
  }
  return m;
}
// the same card can show in two places at once (the bot's revealed card shows in its slot column and in the panel below);
// each copy is matched with the copy that was in the same place, so a card that stays put doesn't fly in again
const spot = el => el.closest('.dock.reveal') ? 'rv' : el.closest('.bslot.rev') ? 'res' : '';
const visible = el => { const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 ? r : null; };
const viewKey = () => [S.ui.screen, S.ui.gtab || '', S.G && S.G.gid].join('|');

// called by emit(), while the screen still shows the previous state
export function motionBefore(){
  before = null;
  if(!S.G || S.ui.screen !== 'game' || !motionOn() || document.documentElement.classList.contains('card-drag')) return;
  const cards = new Map(), piles = new Map(), at = new Map();
  for(const el of document.querySelectorAll('.game [data-uid]')){
    if(el.closest(SKIP)) continue;
    const r = visible(el); if(!r) continue;
    const back = el.dataset.back === '1'; const u = el.dataset.uid; const had = cards.get(u);
    at.set(u + '|' + spot(el), { r, el, back });
    if(!had || (had.back && !back)) cards.set(u, { r, el, back });
  }
  for(const el of document.querySelectorAll('.game [data-zone]')){ if(el.closest(SKIP)) continue; const r = visible(el); if(r) piles.set(el.dataset.zone, r); }
  before = { cards, piles, at, zones: zonesNow, key: viewKey() };
}

const D = 420;
const delta = (from, to) => `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;

// called after each render of the game screen, with the state now on screen
export function motionAfter(V){
  const prev = before; before = null;
  const zones = zoneMap(V); zonesNow = zones;
  if(!prev || prev.key !== viewKey() || !motionOn()) return;
  const seen = new Set(), present = new Set();
  const pileNow = z => { const el = document.querySelector(`.game [data-zone="${z}"]`); return el && !el.closest(SKIP) ? visible(el) : null; };
  let moved = 0;
  for(const el of document.querySelectorAll('.game [data-uid]')){
    if(el.closest(SKIP)) continue;
    const u = el.dataset.uid; present.add(u); const to = visible(el); if(!to) continue;
    const back = el.dataset.back === '1';
    const was = prev.at.get(u + '|' + spot(el)) || prev.cards.get(u);
    if(was){
      seen.add(u);
      const dx = was.r.left - to.left, dy = was.r.top - to.top;
      const flip = was.back && !back;
      if(Math.abs(dx) < 3 && Math.abs(dy) < 3 && Math.abs(was.r.width - to.width) < 3 && !flip) continue;
      if(was.el === el && !flip && Math.hypot(dx, dy) < 3) continue;
      run(el, delta(was.r, to), flip); moved++;
    } else {
      // a card that was not on screen: start it from the pile it was in
      const z = prev.zones.get(u); if(!z) continue;
      const from = prev.piles.get(z) || pileNow(z);
      const flip = FACE_DOWN.has(z) && !back;
      if(from) run(el, delta(from, to), flip);
      else if(flip){ const w = el.offsetWidth / 2; el.animate([{ transform: `translateX(${w}px) perspective(900px) rotateY(90deg) translateX(${-w}px)` }, { transform: 'none' }], { duration: 340, easing: 'ease-out' }); }
      moved++;
    }
  }
  // cards that left the screen: a copy flies to the pile they went into
  for(const [u, was] of prev.cards){
    if(seen.has(u) || present.has(u)) continue;
    const z = zones.get(u); if(!z) continue;
    const to = pileNow(z); if(!to) continue;
    ghost(u, was, to);
    if(++moved > 40) break;
  }
}

function run(el, from, flip){
  const w = el.offsetWidth / 2;   // turn over around the card's middle
  const turn = deg => `translateX(${w}px) perspective(900px) rotateY(${deg}deg) translateX(${-w}px)`;
  const kf = flip
    ? [{ transform: from + ' ' + turn(180), zIndex: 50 }, { transform: turn(90), offset: .55, zIndex: 50 }, { transform: 'none', zIndex: 50 }]
    : [{ transform: from, zIndex: 50 }, { transform: 'none', zIndex: 50 }];
  el.style.transformOrigin = '0 0';
  const a = el.animate(kf, { duration: flip ? D + 120 : D, easing: 'cubic-bezier(.2,.75,.25,1)' });
  a.onfinish = a.oncancel = () => { el.style.transformOrigin = ''; };
}
// fixed-position copy of a card that has left the screen, flying to its pile
function ghost(u, was, to){
  const inst = S.G && S.G.inst[u]; const c = inst && CARDS[inst.c]; if(!c) return;
  const g = document.createElement('div');
  g.className = 'card mv-ghost';
  Object.assign(g.style, spriteStyle(was.back ? c.bk : c.im), { position: 'fixed', left: was.r.left + 'px', top: was.r.top + 'px', width: was.r.width + 'px', height: was.r.height + 'px', margin: 0, zIndex: 60, pointerEvents: 'none', transformOrigin: '0 0' });
  document.body.appendChild(g);
  const end = `translate(${to.left - was.r.left}px, ${to.top - was.r.top}px) scale(${to.width / was.r.width}, ${to.height / was.r.height})`;
  const a = g.animate([{ transform: 'none', opacity: 1 }, { transform: end, opacity: 1, offset: .85 }, { transform: end, opacity: 0 }], { duration: D + 60, easing: 'cubic-bezier(.3,.6,.3,1)' });
  a.onfinish = a.oncancel = () => g.remove();
}
