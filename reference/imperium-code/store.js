import { useEffect, useState } from 'preact/hooks';
import { newGame } from '../engine/setup.js';
import { botNextTask } from '../engine/bot.js';
import { botTurnFinished, endPlayerTurn, solsticeDone, finishGame } from '../engine/flow.js';
import { applyPrompt } from '../engine/player.js';
import { startFx, answerFx, backFx, cancelFx } from '../engine/fx.js';
import * as CP from './campaign.js';
import { SV, saveGame, deleteGame, localState, remoteState, newId, listGames, onSaves, setRemoteHandler } from './saves.js';

const PREF = 'imperium-solo-prefs';
export const S = {
  G: null,
  undo: [],
  pb: { steps: [], idx: -1 },   // bot playback
  auto: false, speed: 900,
  ui: { modal: null, toast: null, sel: [], screen: 'home', tab: null },
  prefs: { askAttacks: false, botView: 'table', confirmEnd: true, skin: 'table' },
};
const subs = new Set();
let ver = 0;
export function emit(){ ver++; for(const f of subs) f(); }
export function useStore(){
  const [, set] = useState(0);
  const seen = ver;
  // subscribe after paint; if something changed in between (e.g. sync finished), render again
  useEffect(() => { const f = () => set(x => x+1); subs.add(f); if(ver !== seen) f(); return () => subs.delete(f); }, []);
  return S;
}
try { const p = JSON.parse(localStorage.getItem(PREF) || 'null'); if(p) Object.assign(S.prefs, p); } catch(e){}
export function savePrefs(){ try { localStorage.setItem(PREF, JSON.stringify(S.prefs)); } catch(e){} emit(); }

// every change is saved (this device at once, other devices through sync)
export function persist(){ if(S.G){ saveGame(S.G); saveUndo(); if(S.G.phase === 'over' && S.G.opts && S.G.opts.campaign) CP.gameEnded(S.G); } }
// the last undo steps are kept on this device only (not synced), so undo works after a reload
const UNDO_KEEP = 10, UNDO_GAMES = 3, UK = id => 'imperium-undo-' + id, UIDX = 'imperium-undo-index';
function saveUndo(){
  const G = S.G; if(!G || !G.gid) return;
  try {
    let idx = JSON.parse(localStorage.getItem(UIDX) || '[]').filter(id => id !== G.gid);
    idx.unshift(G.gid);
    for(const old of idx.slice(UNDO_GAMES)) localStorage.removeItem(UK(old));
    idx = idx.slice(0, UNDO_GAMES); localStorage.setItem(UIDX, JSON.stringify(idx));
    const steps = G.phase === 'over' ? [] : S.undo.slice(-UNDO_KEEP);
    if(!steps.length) localStorage.removeItem(UK(G.gid)); else localStorage.setItem(UK(G.gid), JSON.stringify({ at: undoMark(G), steps }));
  } catch(e){ try { localStorage.removeItem(UK(G.gid)); } catch(_){} }
}
// the steps only apply if the game is still exactly where they were saved (not changed on another device since)
const undoMark = G => JSON.stringify(G).length + '|' + G.rng + '|' + G.log.length + '|' + G.round;
function loadUndo(G){ try { const a = JSON.parse(localStorage.getItem(UK(G.gid)) || 'null'); return a && a.at === undoMark(G) && Array.isArray(a.steps) ? a.steps : []; } catch(e){ return []; } }
export function dropUndo(gid){ try { localStorage.removeItem(UK(gid)); } catch(e){} }
export function latestOngoing(){ return listGames().ongoing[0] || null; }
onSaves(emit);
// the open game follows a newer copy played on another device, unless it was changed here since
setRemoteHandler((gid, G) => {
  if(!S.G || S.G.gid !== gid) return;
  if(!G){ S.G = null; S.ui.screen = 'games'; toast('This game was deleted on another device.'); emit(); return; }
  S.G = G; S.undo = []; dropUndo(gid); S.pb = { steps: [], idx: -1 }; stopAuto(); S.ui.modal = null; emit(); toast('Updated from your other device.');
});

// run a mutation on the live game with an undo point
export function act(fn, opts={}){
  if(!S.G) return;
  if(!opts.noUndo){ S.undo.push(JSON.stringify(S.G)); if(S.undo.length > 80) S.undo.shift(); }
  let err = null;
  try { err = fn(S.G) || null; } catch(e){ console.error(e); err = 'Something went wrong: ' + e.message; }
  if(typeof err === 'string'){ if(!opts.noUndo) S.undo.pop(); toast(err); }
  if(S.G.result && S.G.result.collapse && !S.G.result.player){ finishGame(S.G); stopAuto(); }
  shortChoices();
  persist(); emit();
  return err;
}
// Manual adjustments (outside card effects and the rules) ask first, unless switched off for this game
export function manualAct(label, fn, after){
  const G = S.G; if(!G) return;
  const run = () => { const e = act(fn); if(typeof e !== 'string' && after) after(); };
  if(S.ui.noConfirm && S.ui.noConfirm === G.gid) return run();
  S.ui.confirm = { label, run }; emit();
}
export function manualDo(label, thunk){   // same, for UI steps that are not a single act()
  const G = S.G; if(!G) return;
  if(S.ui.noConfirm && S.ui.noConfirm === G.gid) return thunk();
  S.ui.confirm = { label, run: thunk }; emit();
}
export function undo(){
  const s = S.undo.pop(); if(!s) return toast('Nothing to undo.');
  S.G = JSON.parse(s); S.pb = { steps: [], idx: -1 }; stopAuto(); S.ui.promptHidden = false; S.ui.devHidden = false; S.ui.fxHidden = false;
  S.ui.modal = null; persist(); emit(); toast('Undone.');
}
// ---------- card effects (engine/fx.js) ----------
// start an automated effect; `after` runs once it has fully resolved
export function fxStart(spec, after){
  const e = act(G => startFx(G, spec));
  if(!e){ S.ui.fxHidden = false; S.ui.afterFx = after || null; fxCheckDone(); }
  return e;
}
export function fxAnswer(ans){ act(G => { answerFx(G, ans); }, { noUndo:true }); fxCheckDone(); }
export function fxBack(){ act(G => backFx(G), { noUndo:true }); }
export function fxCancel(){ act(G => { cancelFx(G); }, { noUndo:true }); S.ui.afterFx = null; emit(); toast('Effect cancelled.'); }
function fxCheckDone(){ if(S.G && !S.G.fx && S.ui.afterFx){ const f = S.ui.afterFx; S.ui.afterFx = null; f(); } }
export function toast(msg){ S.ui.toast = { msg, t: Date.now() }; emit(); setTimeout(() => { if(S.ui.toast && Date.now() - S.ui.toast.t > 2600){ S.ui.toast = null; emit(); } }, 2800); }

// short variant choices wait until no other effect is running
function shortChoices(){ const G = S.G; if(G && G.shortTodo && G.shortTodo.length && !G.fx && G.phase !== 'over' && !startFx(G, { kind:'short' })) S.ui.fxHidden = false; }
export function startNew(opts){
  S.G = newGame(opts); S.G.gid = newId(); S.G.created = Date.now(); shortChoices();
  S.undo = []; S.pb = { steps: [], idx: -1 }; S.ui.screen = 'game'; S.ui.modal = null; S.ui.hideScore = false;
  persist(); emit();
}
// campaign: the next game, with the per-game choices (bot, commons, trade, lowered aggression)
export function startCampaignGame(c, per){ startNew(CP.gameOptions(c, per)); CP.gameStarted(c, S.G); }
export function openCampaignNext(id){ S.ui.setup = { mode:'next', cid:id }; S.ui.award = null; quit('home'); }
export async function resumeId(id){
  if(S.G && S.G.gid === id){ S.ui.screen = 'game'; emit(); return; }
  let g = localState(id);
  if(!g){ S.ui.loading = id; emit(); g = await remoteState(id); S.ui.loading = null; }
  if(!g){ toast('This game could not be loaded yet. Check your connection.'); emit(); return; }
  resume(g);
}
export function resume(g){ stopAuto(); S.G = g; S.undo = loadUndo(g); S.pb = { steps: [], idx: -1 }; S.ui.screen = 'game'; S.ui.modal = null; S.ui.hideScore = false; emit(); }
// leave the game; it stays saved in the Games tab
export function quit(to){ stopAuto(); S.G = null; S.ui.modal = null; S.ui.screen = typeof to === 'string' ? to : 'games'; emit(); }
export function abandon(){ const id = S.G && S.G.gid; quit('games'); if(id) deleteGame(id); toast('Game deleted.'); }
export { SV, deleteGame, listGames };

// ---------- view: what the board shows (playback snapshot or live) ----------
export function view(){
  const { pb, G } = S;
  if(G && pb.idx >= 0 && pb.idx < pb.steps.length){
    const st = pb.steps[pb.idx];
    return { ...st.snap, log: G.log, logUpto: st.li, step: st, playback: true };
  }
  return G;
}

// ---------- bot playback ----------
export function botBusy(){ const G = S.G; return G && G.phase === 'bot'; }
export function pendingPrompt(){
  const G = S.G; if(!G || !G.bt) return null;
  if(S.pb.idx < S.pb.steps.length - 1) return null; // still playing back
  return G.bt.prompts[0] || null;
}
export function proceed(){
  const G = S.G; if(!G || G.phase !== 'bot') return;
  const pb = S.pb;
  if(pb.idx < pb.steps.length - 1){ pb.idx++; emit(); return; }
  if(G.bt.prompts.length) { stopAuto(); emit(); return; }
  if(G.bt.queue.length === 0){ finishBot(); return; }
  let guard = 0;
  while(G.bt.queue.length && guard++ < 20){
    const r = botNextTask(G);
    for(const s of r.steps){ pb.steps.push(s); }
    if(r.steps.length) break;
  }
  if(pb.steps.length > 400){ const cut = pb.steps.length - 200; pb.steps.splice(0, cut); pb.idx -= cut; }
  pb.idx = Math.min(pb.idx + 1, pb.steps.length - 1);
  if(G.result){ finishGame(G); stopAuto(); S.pb = { steps: [], idx: -1 }; }
  persist(); emit();
}
export function finishBot(){
  const G = S.G; botTurnFinished(G); S.pb = { steps: [], idx: -1 }; stopAuto();
  if(G.result) finishGame(G);
  persist(); emit();
}
export function skipBot(){
  const G = S.G; let guard = 0;
  while(G.phase === 'bot' && guard++ < 500){
    if(S.pb.idx < S.pb.steps.length - 1){ S.pb.idx = S.pb.steps.length - 1; }
    if(G.bt && G.bt.prompts.length) break;
    proceed();
  }
  emit();
}
let timer = null;
export function startAuto(){ S.auto = true; tick(); emit(); }
export function stopAuto(){ S.auto = false; if(timer) clearTimeout(timer); timer = null; }
function tick(){
  if(timer) clearTimeout(timer);
  if(!S.auto) return;
  const G = S.G;
  if(!G || G.phase !== 'bot'){ stopAuto(); emit(); return; }
  if(pendingPrompt()){ emit(); return; } // wait for the player
  proceed();
  timer = setTimeout(tick, S.speed);
}
export function answerPrompt(ans){
  S.ui.promptHidden = false; const G = S.G; const p = G.bt.prompts.shift();
  S.undo.push(JSON.stringify({ ...G, bt: { ...G.bt, prompts: [p, ...G.bt.prompts] } }));
  const follow = applyPrompt(G, p, ans);
  if(follow) G.bt.prompts.unshift(follow);
  persist(); emit();
  if(S.auto) tick();
}
// always follows the clean-up (or develop) step's own act(): one undo point for both, so a single
// Undo from the bot turn goes straight back to clean-up instead of a half-finished in-between state
export function playerEndTurn(){
  act(G => { endPlayerTurn(G); }, { noUndo: true });
  S.pb = { steps: [], idx: -1 };
  if(S.G.phase === 'bot'){ if(S.prefs.autoStart) startAuto(); else proceed(); }
}
export function endSolstice(){ act(G => solsticeDone(G)); }
