// Questions answered on the 3D table: which cards and piles answer the question an effect asks.
// When an option cannot be seen on the table (a card in a discard pile, the Junk, a deck, or just words), the window (Fx.jsx) asks it, with all options.
import * as K from '../engine/core.js';
import { S, emit, answer } from './store.js';
import { hidePeek } from './Card.jsx';

const promptKey = G => (G.fx.id || '') + ':' + (G.fx.answers || []).length;
const OPEN = new Set(['captain', 'hand', 'staging', 'fleet', 'locs', 'duty', 'status', 'market', 'nz']);
function inSight(G, uid){
  if(!G.inst[uid]) return false;
  let z = K.zoneOf(G, uid); if(z.zone === 'beamed') z = K.zoneOf(G, z.on);   // tucked under its card with the name showing; not drawn any deeper
  return OPEN.has(z.zone) && !(z.side === 'b' && (G.opts.cadet || z.zone === 'hand'));
}

// { p, cards: uid -> key, piles: zone -> key, other: [{ label, key, disabled, why }] options that get a button, multi }
// a key is a card (pick) or the number of the option (choose)
export function tablePick(G){
  const p = G && G.fx && G.fx.prompt; if(!p || S.ui.list3d === promptKey(G)) return null;
  const cards = new Map(), piles = new Map(), other = [];
  if(p.kind === 'pick') for(const it of p.items){ if(!inSight(G, it.uid)) return null; cards.set(it.uid, it.key); }
  else if(p.kind === 'choose') for(const [key, o] of p.options.entries()){
    if(o.u){ if(!inSight(G, o.u) || cards.has(o.u)) return null; if(o.disabled) other.push({ ...o, key }); else cards.set(o.u, key); }
    else if(o.at && !o.disabled && !piles.has(o.at)) piles.set(o.at, key);
    else other.push({ ...o, key });
  }
  return cards.size + piles.size ? { p, cards, piles, other, multi: p.kind === 'pick' && p.max > 1 } : null;
}

// a click on an option: a single choice is made at once, several are ticked and confirmed
export function pickKey(key){
  const p = S.G.fx.prompt; hidePeek(); if(p.kind === 'choose') return answer({ i: key }); if(p.max === 1) return answer({ keys: [key] });
  const sel = S.ui.sel || (S.ui.sel = []), i = sel.indexOf(key); if(i >= 0) sel.splice(i, 1); else if(sel.length < p.max) sel.push(key); emit();
}
export function pickList(on){ hidePeek(); S.ui.look = false; S.ui.list3d = on ? promptKey(S.G) : null; emit(); }
export const listAsked = G => !!S.ui.list3d && S.ui.list3d === promptKey(G);
