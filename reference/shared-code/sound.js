// Table sounds, made on the fly with Web Audio (no sound files): a card snap when a card is played, a soft slide when
// you draw, a riffle when a deck is shuffled, coins when resources change, a low drum for the bot's turn, a bell for
// Solstice and a short fanfare at final scoring. Quiet by design. Settings: prefs.sound (on/off) and prefs.vol (0..1);
// with no choice made yet, sound is on for laptops and off on phones.
import { S } from './store.js';
import { zoneMap } from './motion.js';

let ctx = null, master = null, noiseBuf = null;
export const isPhone = () => { try { return matchMedia('(max-width: 760px), (pointer: coarse) and (max-width: 1023px)').matches; } catch(e){ return false; } };
export const soundOn = () => { const v = S.prefs && S.prefs.sound; return v == null ? !isPhone() : !!v; };
const vol = () => { const v = S.prefs && S.prefs.vol; return typeof v === 'number' ? Math.max(0, Math.min(1, v)) : 0.6; };

function ac(){
  if(ctx) return ctx;
  const C = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext); if(!C) return null;
  try { ctx = new C(); } catch(e){ return null; }
  master = ctx.createGain(); master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for(let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}
// browsers only allow sound after the person has touched the page
if(typeof document !== 'undefined') for(const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, () => { if(soundOn()){ const c = ac(); if(c && c.state === 'suspended') c.resume().catch(() => {}); } }, { capture: true, passive: true });

const env = (g, t, a, peak, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); };
function noise(t, { f = 2000, q = 1, type = 'bandpass', peak = 0.3, a = 0.003, dec = 0.06, f2 = null } = {}){
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const bq = ctx.createBiquadFilter(); bq.type = type; bq.frequency.setValueAtTime(f, t); if(f2) bq.frequency.exponentialRampToValueAtTime(f2, t + a + dec); bq.Q.value = q;
  const g = ctx.createGain(); env(g, t, a, peak, dec); s.connect(bq); bq.connect(g); g.connect(master);
  s.start(t, Math.random() * 0.5); s.stop(t + a + dec + 0.05);
}
function tone(t, { f = 440, type = 'sine', peak = 0.2, a = 0.004, dec = 0.3, f2 = null, lp = null } = {}){
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if(f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + dec);
  const g = ctx.createGain(); env(g, t, a, peak, dec);
  if(lp){ const bq = ctx.createBiquadFilter(); bq.type = 'lowpass'; bq.frequency.value = lp; o.connect(bq); bq.connect(g); } else o.connect(g);
  g.connect(master); o.start(t); o.stop(t + a + dec + 0.05);
}
const SOUNDS = {
  snap: t => { noise(t, { f: 2400, q: 0.9, peak: 0.35, dec: 0.045 }); tone(t, { f: 140, f2: 70, peak: 0.18, dec: 0.07 }); },
  draw: t => { noise(t, { f: 1200, f2: 3200, q: 0.7, peak: 0.12, a: 0.02, dec: 0.12 }); },
  shuffle: t => { for(let i = 0; i < 14; i++) noise(t + i * 0.032 + Math.random() * 0.01, { f: 2600 + Math.random() * 1200, q: 1.2, peak: 0.13, dec: 0.025 }); noise(t + 0.48, { f: 1800, q: 0.8, peak: 0.22, dec: 0.05 }); },
  coin: t => { for(const [d, f] of [[0, 2620], [0.07, 3150]]){ tone(t + d, { f, peak: 0.07, dec: 0.25 }); tone(t + d, { f: f * 2.76, peak: 0.025, dec: 0.12 }); noise(t + d, { f: 6000, q: 2, peak: 0.04, dec: 0.015 }); } },
  drum: t => { for(const d of [0, 0.32]){ tone(t + d, { f: 110, f2: 48, peak: 0.45, a: 0.005, dec: 0.42 }); noise(t + d, { type: 'lowpass', f: 400, peak: 0.15, dec: 0.12 }); } },
  bell: t => { for(const [m, p, dec] of [[1, 0.12, 2.2], [2.4, 0.05, 1.4], [3.9, 0.03, 0.9], [5.4, 0.02, 0.6]]) tone(t, { f: 523 * m, peak: p, a: 0.003, dec }); },
  fanfare: t => { [[523, 0], [659, 0.14], [784, 0.28], [1047, 0.42]].forEach(([f, d], i) => { const dec = i === 3 ? 1.1 : 0.22; tone(t + d, { f, type: 'sawtooth', peak: 0.09, a: 0.02, dec, lp: 2200 }); tone(t + d, { f: f / 2, type: 'triangle', peak: 0.06, a: 0.02, dec }); }); },
};
let lastAt = {};
export function play(name, force){
  if(!force && !soundOn()) return;
  try { if(typeof window !== 'undefined' && window.__sndLog) window.__sndLog.push(name); } catch(e){}
  const c = ac(); if(!c || !SOUNDS[name]) return;
  if(c.state === 'suspended') c.resume().catch(() => {});
  const now = c.currentTime; if(!force && lastAt[name] && now - lastAt[name] < 0.09) return; lastAt[name] = now;
  master.gain.value = vol();
  try { SOUNDS[name](now + 0.01); } catch(e){}
}

// after each render of the game: compare with the last state and play what happened
let prev = null;
const resSum = o => o && o.res ? Object.values(o.res).reduce((a, b) => a + (+b || 0), 0) : 0;
export function soundAfter(V, G){
  if(!V || !G) return;
  const zones = zoneMap(V);
  const now = { gid: G.gid, phase: G.phase, round: G.round, over: !!G.result || G.phase === 'over', pres: resSum(V.p), bres: resSum(V.b), deck: (V.p.deck || []).length, bdeck: V.b ? (V.b.deck || []).length : 0, zones };
  const was = prev; prev = now;
  if(!was || was.gid !== now.gid || !soundOn()) return;
  const out = new Set();
  if(now.over && !was.over) out.add('fanfare');
  else if(now.phase !== was.phase && now.phase === 'bot') out.add('drum');
  else if((now.phase !== was.phase && now.phase === 'solstice') || now.round > was.round) out.add('bell');   // every Solstice, with or without effects to resolve
  let played = 0, drawn = 0;
  for(const [u, z] of now.zones){ const w = was.zones.get(u); if(w === z) continue;
    if(z === 'p:play' || z === 'b:play' || z === 'p:history' || z === 'b:history' || z === 'p:discard' && w === 'p:hand') played++;
    else if(z === 'p:hand' && w !== 'p:hand') drawn++; }
  if((now.deck > was.deck + 2 && drawn === 0) || now.bdeck > was.bdeck + 2) out.add('shuffle');
  if(played) out.add('snap'); else if(drawn) out.add('draw');
  if(now.pres !== was.pres || now.bres !== was.bres) out.add('coin');
  let i = 0; for(const n of out){ const k = n; setTimeout(() => play(k), i++ * 110); }
}
