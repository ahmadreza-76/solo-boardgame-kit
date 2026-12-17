// Effect runner. Every multi-step piece of play (a card operation, a Bot turn, the Control step...)
// is a generator that `yield`s prompts and receives the answer. G keeps only serialisable data:
// G.fx = { spec, snap (state before it started), answers, prompt }. The live generator is rebuilt by
// replaying the answers after a reload or an undo. (Same design as the Imperium app's fx.js.)
const KINDS = {};
export function registerKind(kind, factory){ KINDS[kind] = factory; }
let LIVE = null;
const stateJSON = G => JSON.stringify({ ...G, fx: null });
function makeGen(G, spec){ const f = KINDS[spec.kind]; if(!f) throw new Error('unknown effect kind ' + spec.kind); return f(G, spec); }
export function startFx(G, spec){
  if(G.fx) return 'Finish the effect in progress first.';
  G.fx = { id: String(G.uidN) + ':' + G.log.length + ':' + spec.kind, spec, snap: stateJSON(G), answers: [], prompt: null };
  LIVE = { G, id: G.fx.id, gen: makeGen(G, spec), used: 0 };
  return advance(G, undefined);
}
function advance(G, ans){
  let r;
  try { r = LIVE.gen.next(ans); }
  catch(e){ const fx = G.fx; assign(G, JSON.parse(fx.snap), null); LIVE = null; console.error(e); return 'Something went wrong: ' + e.message; }
  if(r.done){ G.fx = null; LIVE = null; return null; }
  G.fx.prompt = r.value; return null;
}
// effects that can be called off as a whole (the UI's Cancel); answering No to "Pay with Glory?" in one calls it off
export const CANCELABLE = new Set(['play', 'activate', 'mission', 'enlistDev']);
export function answerFx(G, ans){
  if(!G.fx) return null;
  if((G.fx.prompt?.gloryAsk || G.fx.prompt?.cancelOnNo) && ans && ans.yes === false && CANCELABLE.has(G.fx.spec.kind)){ cancelFx(G); return null; }
  if(G.fx.prompt?.burnWarn && ans && ans.yes === false && burnCancelable(G)){ cancelFx(G); return null; }
  if(!LIVE || LIVE.G !== G || LIVE.id !== G.fx.id || LIVE.used !== G.fx.answers.length) rebuild(G);
  G.fx.answers.push(ans); LIVE.used++;
  return advance(G, ans);
}
function assign(G, st, fx){ for(const k of Object.keys(G)) delete G[k]; Object.assign(G, st); G.fx = fx; }
export function rebuild(G){
  const fx = G.fx;
  assign(G, JSON.parse(fx.snap), fx);
  delete fx.roundAt; // set again by the replay if it reaches the new round
  LIVE = { G, id: fx.id, gen: makeGen(G, fx.spec), used: 0 };
  const patch = i => { const pt = (fx.patches || []).find(x => x.at === i); if(pt) assign(G, JSON.parse(pt.st), fx); };
  let r = LIVE.gen.next();
  fx.answers.forEach((a, i) => { if(r.done) return; patch(i); LIVE.used++; r = LIVE.gen.next(a); });
  if(!r.done) patch(fx.answers.length);
  fx.prompt = r.done ? null : r.value;
  if(r.done){ G.fx = null; LIVE = null; }
}
export function cancelFx(G){ if(!G.fx) return; assign(G, JSON.parse(G.fx.snap), null); LIVE = null; }
// Step back from the first question of a new round goes back to before End turn (owner, 2026-12-13), never into the
// Bot's turn: the whole Clean-up + Bot turn effect is called off
export function backFx(G){
  if(!G.fx || !G.fx.answers.length) return 'Nothing to step back.';
  if(G.fx.roundAt != null && G.fx.answers.length <= G.fx.roundAt){ cancelFx(G); return null; }
  G.fx.answers.pop(); if(G.fx.patches) G.fx.patches = G.fx.patches.filter(x => x.at <= G.fx.answers.length); rebuild(G); return null; }
// a manual change made while a prompt waits: kept so that rebuilding the effect (undo, reload) does not lose it
export function patchFx(G){ if(!G.fx) return; const at = G.fx.answers.length; G.fx.patches = (G.fx.patches || []).filter(x => x.at !== at); G.fx.patches.push({ at, st: stateJSON(G) }); }
export function dropLive(){ LIVE = null; }
// called by the effect when your new round begins: answers given before this point belong to the Clean-up and the Bot's turn
export function markRoundStart(G){ if(G.fx && LIVE && LIVE.G === G) G.fx.roundAt = LIVE.used; }

// the Burn warning (owner, 2026-12-13): before something you do takes the last card of the Incident deck (the Burn:
// the game ends at once and the Bot wins), ask first. No calls the whole action off (End turn: back to before it).
// Only on your turn: the Bot's own turn never stops to ask.
const burnCancelable = G => !!G.fx && (CANCELABLE.has(G.fx.spec.kind) || G.fx.spec.kind === 'endTurn');
export function* burnWarn(G){
  if(!G.fx || G.result || G.active !== 'p' || G.m.incident.length !== 1) return true;
  const can = burnCancelable(G);
  const a = yield ask.yes('Last Incident card', 'This takes the last card of the Incident deck. That triggers the Burn: the game ends at once and the Bot wins, whatever the score.',
    { burnWarn: true, yesLabel: 'Take it and end the game', noLabel: can ? (G.fx.spec.kind === 'endTurn' ? 'Undo End turn' : 'Cancel this action') : null });
  return !!(a && a.yes);
}
// prompt builders
export const ask = {
  choose: (title, options, extra = {}) => ({ kind: 'choose', title, options, ...extra }),
  pick: (title, items, min, max, extra = {}) => ({ kind: 'pick', title, items, min, max, ...extra }),
  yes: (title, text, extra = {}) => ({ kind: 'confirm', title, text, ...extra }),
  info: (title, text, extra = {}) => ({ kind: 'info', title, text, ...extra }),
  manual: (title, text, extra = {}) => ({ kind: 'manual', title, text, ...extra }),
};
// pick cards: forced picks (exactly as many as available and mandatory) resolve on their own
export function* pickCards(title, uids, min, max, extra = {}){
  uids = [...new Set(uids)];
  if(!uids.length) return [];
  max = Math.min(max, uids.length); min = Math.min(min, max);
  if(min === max && uids.length === min && !extra.noAuto) return uids.slice();
  const a = yield ask.pick(title, uids.map(u => ({ key: u, uid: u })), min, max, extra);
  return ((a && a.keys) || []).filter(k => uids.includes(k));
}
export function* chooseOpt(title, options, extra = {}){
  const live = options.map((o, i) => ({ ...o, i })).filter(o => !o.disabled);
  if(!live.length) return -1;
  if(live.length === 1 && !extra.always) return live[0].i;
  const a = yield ask.choose(title, options.map(o => ({ label: o.label, disabled: !!o.disabled, why: o.why || '' })), extra);
  return a ? a.i : -1;
}
export function* confirm(title, text, extra = {}){ const a = yield ask.yes(title, text, extra); return !!(a && a.yes); }
