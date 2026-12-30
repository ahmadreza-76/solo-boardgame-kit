// The 3D table: lays the game out as real pieces (cards, piles, crew boards with cubes, standing ships, Away Teams,
// crystals, latinum bars, Glory tokens) for src/three/table3d.js, in the places the rulebook gives them (p5 to p7).
// Same game, same rules, same windows: a click opens the same card or pile window as the 2D board.
import * as K from '../engine/core.js';
import { MARKET_SUITS } from '../engine/util.js';
import { KHAN_TRAITS } from '../engine/bot.js';
import { S, emit, savePrefs, toast } from './store.js';
import { zoneMap, motionOn } from './motion.js';
import { imgOf, backOf, nameOfK, showPeek, hidePeek, TOUCH } from './Card.jsx';
import { Table3DHost } from '../three/Host.jsx';

export const table3dOn = () => !!S.prefs.view3d;
export function setTable3d(on){ hidePeek(); S.prefs.view3d = !!on; savePrefs(); }

const T = 0.05;   // card thickness, as in table3d.js
const BLANK = 'img/b_13817b3078e5.webp';   // the plain card back
const SIZE = [119, 98];
const VIEWS = { table: { x0: -56, x1: 56, z0: -42, z1: 47 }, market: { x0: -47, x1: 13, z0: -14, z1: 10 }, nz: { x0: 15, x1: 48, z0: -14.5, z1: 10, tilt: .9 }, mine: { x0: -56.5, x1: 56.5, z0: 12, z1: 45.4, tilt: 1.36, at: .12 }, bot: { x0: -56.5, x1: 56.5, z0: -43, z1: -16, tilt: 1.1 } };
const TABS = [['table', 'Table', '1'], ['market', 'Market', '2'], ['nz', 'Neutral Zone', '3'], ['mine', 'You', '4'], ['bot', 'Bot', '5']];
const THEMES = {
  console: { room: 'lounge', bg: '#050a14', table: '#0b1730', grain: 'stars', nebula: 'rgba(60,110,220,.2)', rim: '#16294b', rimMetal: .6, floor: '#03060d', trim: '#4fc3f7', you: '#12305c', bot: '#4a2430', mid: '#152646', ink: '#dfeaff', hot: '#4fc3f7', pick: '#63e08a', sunColor: '#eaf2ff' },
  rulebook: { room: 'briefing', bg: '#d8d1c2', table: '#d9d3c6', rim: '#1c3d6e', floor: '#c5bda9', trim: '#1c3d6e', trimMetal: 0, you: '#a9c0e2', bot: '#e3b3ae', mid: '#d9d2c2', ink: '#16233c', fx: '#1c6fe0', light: true, hot: '#1c6fe0', pick: '#1f9e4d', sun: 1.25, hemi: .55 },
  bridge: { room: 'bridge', bg: '#000000', table: '#121016', rim: '#ff9c3a', floor: '#000000', trim: '#cc99cc', trimMetal: 0, you: '#1e2b48', bot: '#48202a', mid: '#262130', ink: '#ffd9a8', fx: '#ffb35c', hot: '#ff9c3a', pick: '#63e08a' },
};
const BASE = { p: { console: '#4fc3f7', rulebook: '#2b63b8', bridge: '#99ccff' }, b: { console: '#e0563c', rulebook: '#c8202f', bridge: '#ff7755' } };
const CUBE = { research: '#2f9be6', influence: '#f0c52c', military: '#d8362c' };

// ---------------------------------------------------------------- art painted for the pieces (everything else is the game's own art)
function paint(name, c, w, h){
  if(name === 'tick'){ c.fillStyle = '#2f7d4b'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = w / 8; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(w * .29, h * .52); c.lineTo(w * .45, h * .68); c.lineTo(w * .73, h * .35); c.stroke(); }
  if(name === 'claim'){ c.fillStyle = '#ffc94a'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a2500'; c.beginPath(); for(let i = 0; i < 10; i++){ const r = w * (i % 2 ? .16 : .37), a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(w / 2 + r * Math.cos(a), h * .52 + r * Math.sin(a)); } c.fill(); }   // a mission whose goal is met
  const n = /^count(\d+)$/.exec(name);   // a number plate: how many Glory tokens lie here
  if(n){ c.fillStyle = '#081226'; c.fillRect(0, 0, w, h); c.strokeStyle = '#7cc4ff'; c.lineWidth = w * .06; c.beginPath(); c.arc(w / 2, h / 2, w * .44, 0, 7); c.stroke(); c.fillStyle = '#fff'; c.font = `700 ${w * (n[1].length > 1 ? .56 : .72)}px Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; const q = c.measureText(n[1]); c.fillText(n[1], w / 2, h / 2 + (q.actualBoundingBoxAscent - q.actualBoundingBoxDescent) / 2); }
  const m = /^khan(\d+)$/.exec(name);   // a marked trait tile of Khan's board: cut from the picture of the tiles' backs (seen from behind, so left and right swap)
  if(m){ c.fillStyle = '#2c1c17'; c.fillRect(0, 0, w, h); khanBacks(im => { const [cx, cy, cw, ch] = tileCut(+m[1]), W = im.naturalWidth / 620, H = im.naturalHeight / 483; c.drawImage(im, cx * W, cy * H, cw * W, ch * H, 0, 0, w, h); for(const f of later) f(); }); }
}
const later = new Set(); let khanIm = null;
function khanBacks(f){ if(khanIm && khanIm.complete && khanIm.naturalWidth){ f(khanIm); return; } if(!khanIm){ khanIm = new Image(); khanIm.src = 'boards/khan_crew_board_b.webp'; } khanIm.addEventListener('load', () => f(khanIm), { once: true }); }
const artSize = n => n.startsWith('khan') ? [1226, 296] : [256, 256];

// ---------------------------------------------------------------- the layout
const shipSrc = k => 'ships/' + nameOfK(k).toLowerCase().replace(/[^a-z0-9]/g, '') + '.webp';
const wob = (i, a) => ((Math.sin(i * 12.9898 + a * 78.233) * 43758.5453) % 1 + 1) % 1 - .5;   // a fixed little untidiness
export const boardImg = P => { const k = P.crew.toLowerCase(), adv = P.board === 'advanced'; return `boards/${k === 'khan' ? 'khan_crew_board_a' : `${k}_crew_board_${adv ? 'advanced' : 'basic'}_a`}.webp`; };   // Khan: side b is the back of his trait tiles
// where the pieces lie on a crew board, as parts of its picture: a cube on step v of track r, and Khan's trait tile i with its cut from the backs' picture
const cubeAt = (r, v) => [(87 + v * 58.5) / 1055, (410 + r * 161) / 819], tileAt = i => [(179 + (i % 3) * 342) / 1045, (380 + Math.floor(i / 3) * 118) / 815], tileCut = i => [15 + (2 - i % 3) * 203, 204 + Math.floor(i / 3) * 70, 182, 44];   // of 620 x 483
const TRACKS = ['research', 'influence', 'military'], onTrack = v => Math.max(0, Math.min(15, v)), pc = n => (n * 100).toFixed(2) + '%';
// the board large, in a window, with the same pieces on it
export function BoardPic({ P }){
  const khan = P.crew === 'Khan', marked = khan ? (P.marked || []).map(q => q.e) : [];
  const at = ([x, y]) => ({ left: pc(x), top: pc(y) });
  return <div class="t3-boardpic"><img src={boardImg(P)} alt={`${P.crew} crew board. ` + (khan ? `Traits marked: ${marked.join(', ') || 'none'}` : TRACKS.map(k => `${k} ${P.spec[k]}`).join(', '))} />
    {khan ? KHAN_TRAITS.map((t, i) => { if(!marked.includes(t)) return null; const [x, y, w, h] = tileCut(i); return <span key={t} class="bp-tile" style={at(tileAt(i))}><img src="boards/khan_crew_board_b.webp" alt="" style={{ width: pc(620 / w), height: pc(483 / h), left: pc(-x / w), top: pc(-y / h) }} /></span>; })
      : TRACKS.map((k, r) => <span key={k} class="bp-cube" title={`${k[0].toUpperCase() + k.slice(1)}: step ${P.spec[k]}`} style={{ ...at(cubeAt(r, onTrack(P.spec[k]))), background: CUBE[k] }}>{P.spec[k]}</span>)}
  </div>;
}
const short = (s, n = 17) => (s || '').length > n ? s.slice(0, n - 1) + '…' : s;

// ui: { hot: Set of usable cards, claim: a mission can be claimed, pick: the question answered on the table (pick3d.js), picked: what is ticked, reveal: the card the Bot shows, acc: its two command cards, canDrag }
export function layout(G, ui, theme, skin){
  const items = [], used = new Set(), ink = theme.ink, inst = G.inst; const p = G.p, b = G.opts.cadet ? null : G.b, m = G.m;
  const put = it => { if(!used.has(it.id)){ used.add(it.id); items.push(it); } };
  const text = (id, t, x, z, o = {}) => t && put({ id: 't:' + id, kind: 'text', text: t, x, z, y: .1, size: 1.55, color: ink, w: 7.6, ...o });
  const mat = (id, x, z, w, h, color) => put({ id: 'mat:' + id, kind: 'mat', x, z, y: 0, w, h, color, trim: theme.trim });
  const base = .1, picking = !!ui.pick;
  const face = u => imgOf(inst[u].k), back = u => backOf(inst[u].k) || BLANK;
  const glowOf = u => TOUCH.has(u) ? '#ffc94a' : !picking && ui.hot.has(u) ? theme.hot : null;

  // small pieces
  const glory = (id, n, x, y, z, per = 5, step = 2.15) => { for(let i = 0; i < Math.min(n, 60); i++) put({ id: `${id}:g${i}`, kind: 'cut', img: 'gicons/token-glory.webp', h: 1.95, th: .2, x: x + Math.floor(i / per) * step + wob(i, 3) * .12, y: y + (i % per) * .2, z: z + wob(i, 5) * .12, ry: wob(i, 1) * .8 }); };
  const count = (id, n, x, y, z, r) => put({ id: id + ':n', kind: 'token', shape: 'disc', r, th: .12, tex: 'art:count' + n, edge: '#7cc4ff', x, y, z });
  const crystals = (id, n, x, y, z, rows = 2) => { for(let i = 0; i < Math.min(n, 24); i++) put({ id: `${id}:d${i}`, kind: 'crystal', x: x + Math.floor(i / rows) * 1.55 + wob(i, 2) * .25, y, z: z + (i % rows - (rows - 1) / 2) * 1.6 + wob(i, 4) * .2, ry: i * 1.7, s: .78 }); };
  const bars = (id, n, x, y, z, per = 6) => { for(let i = 0; i < Math.min(n, 36); i++){ const q = i % per, lay = q < 3 ? 0 : q < 5 ? 1 : 2, k = q < 3 ? q : q < 5 ? q - 3 + .5 : 1; put({ id: `${id}:l${i}`, kind: 'bar', x: x + Math.floor(i / per) * 2.3, y: y + lay * .55, z: z + (k - 1) * .98 }); } };
  const team = (id, who, x, y, z, i) => put({ id, kind: 'cut', img: `gicons/token-at-${who === 'p' ? 'you' : 'bot'}.webp`, h: 1.5, th: .2, fx: 'beam', x: x + wob(i, 7) * .1, y, z, ry: wob(i, 9) * .5 });
  const stand = (u, s, x, y, z) => inst[u] && K.C(G, u).suit === 'ship' && put({ id: 'ship:' + u, kind: 'stand', fx: 'warp', from: 'c:' + u, img: shipSrc(inst[u].k), h: 4.8, base: BASE[s][skin] || BASE[s].console, x, y, z, hit: true, still: true, data: { card: u } });
  const fleetAt = (s, loc) => G[s].fleet.filter(u => inst[u].at === loc);
  // on a LOCATION card: your ships and Away Teams on the half nearest you, the Bot's on the half nearest the Bot, resources between them
  const onLocation = (u, x, y, z) => {
    const i = inst[u], t = i.tok || {}, near = i.ex ? .75 : 1.85, step = i.ex ? 1.55 : 1.6; let q = x - 2.1;
    if(t.glory){ glory('k:' + u, t.glory, q, y, z, 4); q += Math.ceil(Math.min(t.glory, 60) / 4) * 2.1; if(t.glory > 1){ count('k:' + u + ':g', t.glory, q - .3, y, z, .95); q += 1.7; } }
    if(t.dil){ crystals('k:' + u, t.dil, q, y, z, 1); q += t.dil * 1.55; }
    for(let n = 0; n < Math.min(t.lat || 0, 36); n++) put({ id: `k:${u}:l${n}`, kind: 'bar', x: q + Math.floor(n / 3) * 2.3, y: y + (n % 3) * .55, z });
    for(const [s, d] of [['p', 1], ['b', -1]]) if(G[s]){
      const teams = Math.min((i.at && i.at[s]) || 0, 36), ships = fleetAt(s, u), n = ships.length;
      for(let k = 0; k < teams; k++) team(`k:${u}:${s}${k}`, s, x - 2.3 + (k % 2) * 1.6, y + Math.floor(k / 4) * .2, z + d * (near + (Math.floor(k / 2) % 2) * step), k);
      ships.forEach((w, k) => stand(w, s, x + 1.6 + (n > 1 ? (k % 2) * .8 - .4 : 0), y, z + d * (near + step / 2) + (n > 1 ? (k / (n - 1) - .5) * 2 : 0)));
    }
  };
  const isLoc = u => K.C(G, u).suit === 'location';
  // everything that lies on another card: resources
  const onCard = (u, x, y, z) => {
    if(isLoc(u)) return onLocation(u, x, y, z);
    const t = inst[u].tok || {}; let q = 0;
    if(t.glory){ glory('k:' + u, t.glory, x - 2, y, z + 3, 4); if(t.glory > 1){ count('k:' + u + ':g', t.glory, x + Math.ceil(Math.min(t.glory, 60) / 4) * 2.1 - 1.8, y, z + 3, 1.15); q += 2.3; } q += Math.ceil(Math.min(t.glory, 60) / 4) * 2.1; }
    if(t.dil){ crystals('k:' + u, t.dil, x - 2.2 + q, y, z + 2.9); q += Math.ceil(t.dil / 2) * 1.5; } if(t.lat) bars('k:' + u, t.lat, x - 1.9 + q, y, z + 2.9);
  };
  // a face-up card; the cards beamed to it are tucked under it with their names showing above it
  const card = (u, x, z, o = {}) => {
    if(!u || !inst[u]) return; const i = inst[u], beam = i.beam || [], n = beam.length; let y = base;
    beam.forEach((g, j) => { if(inst[g]) put({ id: 'c:' + g, uid: g, kind: 'card', face: face(g), back: back(g), x, z: z - (n - j) * Math.min(1.3, 2.9 / n), y: y + j * T, hit: true, data: { card: g, list: beam }, glow: glowOf(g) }); }); y += n * T;
    put({ id: 'c:' + u, uid: u, kind: 'card', face: face(u), back: back(u), x, z, y, ry: i.ex ? -Math.PI / 2 : 0, hit: true, data: { card: u, list: o.list }, glow: glowOf(u) });
    onCard(u, x, y + T, z);
    if(o.label) text('c' + u, o.label, x, z + 5.35, { size: 1.35, ...(o.lw ? { w: o.lw } : {}) });
  };
  const locLabel = u => { const a = K.tokensAt(G, 'p', u), c = b ? K.tokensAt(G, 'b', u) : 0; return a || c ? [a ? `You ${a}` : '', c ? `Bot ${c}` : ''].filter(Boolean).join(' · ') : nameOfK(inst[u].k); };
  // a row of cards that closes up when it gets full. list: [{ u, label }]; an exhausted card lies sideways and takes more room
  const row = (list, x0, x1, z) => {
    const w = q => (inst[q.u].ex ? 9.3 : 7.2) + (q.gap || 0); const total = list.reduce((a, q) => a + w(q), 0), k = Math.min(1, (x1 - x0) / Math.max(1, total)); let x = x0;
    for(const q of list){ const cw = w(q) * k; card(q.u, x + (q.gap || 0) * k + (cw - (q.gap || 0) * k) / 2, z, { label: q.label, list: q.list, lw: Math.max(3.6, cw - .4) }); x += cw; }
  };
  const group = (uids, label) => uids.map((u, i) => ({ u, label: typeof label === 'function' ? label(u) : label, list: uids, gap: i ? 0 : 1.2 }));
  const shipLabel = u => { if(K.C(G, u).suit !== 'ship') return short(nameOfK(inst[u].k)); const a = inst[u].at; return a && a !== true && inst[a] ? '@ ' + short(nameOfK(inst[a].k)) : 'Not warped'; };
  // a pile: face up (its top card, the last in the list) or face down, with its name and count in front
  const pile = (zone, title, label, uids, x, z, o = {}) => {
    const n = uids.length, top = n ? uids[o.first ? 0 : n - 1] : null; const f = top && (o.up ? face(top) : back(top));
    put({ id: 'z:' + zone, zone, kind: 'deck', n, face: f, back: top ? back(top) : null, x, z, y: o.y ?? base, ry: o.ry || 0, hit: true, data: { pile: { title, uids, down: !o.up }, tip: o.tip ? [title, n] : null, card: o.up ? top : null, only: !!o.only }, glow: o.warn ? '#e2543f' : null });
    if(!o.tip) text(zone, o.text || `${label} ${n}`, x, z + (o.ry ? 4.1 : 5.35));
    return (o.y ?? base) + n * T;
  };
  // a crew board with its cubes in the cut-out tracks (Khan: his trait tiles turn over when marked)
  const board = (s, x, z) => {
    const P = G[s], W = 18.6, H = 14.4, claim = s === 'p' && ui.claim; put({ id: 'board:' + s, kind: 'board', img: boardImg(P), w: W, h: H, th: .3, x, z, y: 0, hit: true, data: { board: s, tip: claim ? ['Mission goal met: click to claim it', '★'] : null }, glow: claim ? '#ffc94a' : null, pulse: claim, badge: claim ? { tex: 'art:claim', edge: '#ffc94a', x: -7.4, z: -5.3 } : null }); const at = (px, py) => [x + (px - .5) * W, z + (py - .5) * H];
    if(P.crew === 'Khan'){ const marked = (P.marked || []).map(q => q.e); KHAN_TRAITS.forEach((t, i) => { if(!marked.includes(t)) return; const [cx, cz] = at(...tileAt(i)); put({ id: `q:${s}:${t}`, kind: 'board', img: 'art:khan' + i, flip: true, w: 5.38, h: 1.27, th: .12, x: cx, z: cz, y: .3 }); }); return; }
    TRACKS.forEach((k, r) => { const [cx, cz] = at(...cubeAt(r, onTrack(P.spec[k]))); put({ id: `q:${s}:${k}`, kind: 'cube', r: .86, color: CUBE[k], x: cx, z: cz, y: .2 }); });
  };
  // dilithium, latinum and Glory of a player: a row for each, its number first; a full row closes up
  const supply = (s, x, z, room) => { const q = G[s].res, x0 = x + 2.2; const num = (k, v, i) => text(`${s}:${k}`, String(v), x, z + i * 2.1, { size: 1.9 }); const near = (n, w) => Math.min(w, room / Math.max(1, n));
    num('dil', q.dil, 0); for(let i = 0; i < Math.min(q.dil, 24); i++) put({ id: `r:${s}:d${i}`, kind: 'crystal', x: x0 + i * near(q.dil, 1.6), y: base, z: z + wob(i, 4) * .2, ry: i * 1.7, s: .7 });
    num('lat', q.lat, 1); for(let i = 0; i < Math.min(q.lat, 36); i++) put({ id: `r:${s}:l${i}`, kind: 'bar', x: x0 + Math.floor(i / 3) * near(Math.ceil(q.lat / 3), 2), y: base + (i % 3) * .55, z: z + 2.1 });
    num('glory', q.glory, 2); glory('r:' + s, q.glory, x0, base, z + 4.2, 5, near(Math.ceil(q.glory / 5), 2.05)); };
  // Away Teams you can still send wait on the Captain card
  const pool = (s, x, z) => { for(let i = 0; i < Math.min(G[s].atPool, 40); i++) team(`at:${s}:${i}`, s, x + 2.7, base + T + Math.floor(i / 5) * .2, z - 2.9 + (i % 5) * 1.6, i); };

  // --- mats
  mat('you', 0, 28.7, 113, 33.8, theme.you); mat('mid', .5, -2.4, 97, 25.2, theme.mid); if(b) mat('bot', 0, -29.6, 113, 27, theme.bot);

  // --- the card the Bot reveals is held up
  if(ui.reveal && inst[ui.reveal]) put({ id: 'c:' + ui.reveal, uid: ui.reveal, kind: 'card', face: face(ui.reveal), back: back(ui.reveal), show: { i: 0, n: 1 }, hit: true, data: { card: ui.reveal }, glow: '#ffc94a' });

  // --- common area: Encounters and Junk, the Market under its strip, Incidents, Stardate, Neutral Zone
  const zd = -9.5, zm = 4.1, MX = [-33.1, -25.7, -18.3, -10.9];
  pile('m:encounter', 'Encounter deck', 'Encounters', m.encounter, -42.6, zd); pile('m:junk', 'Junk', 'Junk', m.junk, -42.6, zm, { up: true });
  put({ id: 'strip', kind: 'board', img: 'boards/market_strip_a.webp', w: 30.7, h: 2.34, th: .2, x: -22, z: -2.05, y: base });
  MARKET_SUITS.forEach((s, i) => { pile('m:' + s, s.charAt(0).toUpperCase() + s.slice(1) + ' Market deck', s.charAt(0).toUpperCase() + s.slice(1), m.decks[s], MX[i], zd); const u = m.slot[s]; if(u) card(u, MX[i], zm, { list: MARKET_SUITS.map(q => m.slot[q]).filter(Boolean) }); else put({ id: 'e:' + s, kind: 'deck', n: 0, x: MX[i], z: zm, y: base }); });
  pile('m:incident', 'Incident deck', 'Incidents', m.incident, -1.6, zd, { warn: m.incident.length <= 3 }); if(m.rewards.length) pile('m:rewards', 'Reward pile', 'Rewards', m.rewards, -1.6, zm, { up: true });
  pile('m:locDeck', 'Location deck', 'Locations', m.locDeck, 7.4, zd);
  { const top = K.topStardate(G); if(top){ const r = G.sdTable[inst[top].k] || {}, y = pile('m:sd', 'Stardate', 'Stardate', m.sd, 7.4, zm, { up: true, first: true, only: true, text: `Stardate ${r.n || ''} of ${Object.keys(G.sdTable).length}` }); glory('sd', m.sdGlory, 5.35, y, zm - 2.6, Math.max(4, Math.ceil(m.sdGlory / 3)), 2.05); if(m.sdGlory) count('sd', m.sdGlory, 7.4, y, zm + 1, 2.2); } }
  const NZ = -2.3; m.nz.forEach((u, i) => { const x = 20.4 + i * 11.2; if(u) card(u, x, NZ, { label: locLabel(u), list: m.nz.filter(Boolean), lw: 10.4 }); else put({ id: 'nz' + i, kind: 'deck', n: 0, x, z: NZ, y: base }); });
  text('nz', 'Neutral Zone', 13.1, NZ, { size: 1.8, w: 20, ry: Math.PI / 2 });

  // --- you, as in the rulebook (p7): Reserve across the Developments and the Status card over the crew board; Duty Officer, Captain and
  // deck in a column; from there the Locations, the Fleet and the Staging area run to the right, with the discard pile at the far end
  const z1 = 17.4, z2 = 28.8, z3 = 39.4, CC = -30.2, R0 = -25.6, END = 51.6; const empty = (id, t, x, z) => { put({ id: 'e:' + id, kind: 'deck', n: 0, x, z, y: base }); text('e' + id, t, x, z, { size: 1.3, w: 5.8 }); };
  const y0 = pile('p:dev', 'Your Developments', '', p.dev, -49.6, 19, { up: true, tip: true }); pile('p:reserve', 'Your Reserve', '', p.reserve, -49.6, 15, { tip: true, ry: Math.PI / 2, y: y0 }); text('p:back', `Reserve ${p.reserve.length} · Develop. ${p.dev.length}`, -49.6, 24.05, { size: 1.2, w: 8.6 });
  row(group(p.status, p.inert ? `Status · ${p.inert} inert` : 'Status'), -44.6, -35.4, z1);
  board('p', -45.8, 37.9);
  for(let i = 0; i < Math.min(p.actions, 12); i++) put({ id: 'act' + i, kind: 'cut', img: 'gicons/token-act.webp', h: 3.7, th: .22, x: -53.6 + i * Math.min(1.35, 6 / p.actions), y: base, z: 26.6, ry: wob(i, 1) * .16 });
  supply('p', -45.4, 24.8, 8.4);
  if(p.duty.length) card(p.duty[0], CC, z1, { label: 'Duty Officer', list: p.duty }); else empty('duty', 'Duty Officer', CC, z1);
  card(p.captain, CC, z2, { label: 'Captain' }); pool('p', CC, z2); pile('p:deck', 'Your deck', 'Deck', p.deck, CC, z3);
  row([...group(p.duty.slice(1), 'Duty Officer'), ...group(p.locs, locLabel)], R0, END - 4.6, z1); if(!p.locs.length) empty('locs', 'Locations', R0 + 4.8, z1);
  row(group(p.fleet, shipLabel), R0, END - 4.6, z2); if(!p.fleet.length) empty('fleet', 'Fleet', R0 + 4.8, z2);
  row(group(p.staging, 'Staging'), R0, END - 4.6, z3); if(!p.staging.length) text('estag', 'Staging area', R0 + 8, z3, { size: 1.3, w: 14 });
  pile('p:discard', 'Your discard pile', 'Discard', p.discard, END, z3, { up: true }); pile('p:log', "Your Captain's Log", 'Log', p.log, END, z2, { up: true }); if(p.reinf) pile('p:reinf', 'Your Reinforcement pile', 'Reinforce', p.reinf, END, z1, { up: true });
  // a ship that has not warped stands on its own card
  for(const u of p.fleet) if(!used.has('ship:' + u)) { const h = items.find(q => q.id === 'c:' + u); if(h) stand(u, 'p', h.x, h.y + T, h.z - 2); }

  // --- the Bot, across the table, as in the solo rulebook (p2): crew board and Supplement deck, Captain with the Controlled area, Bot deck with the Staging area
  if(b){
    const zb1 = -23.4, zb2 = -35; board('b', -45.8, -24.4); pile('b:supp', 'Bot Supplement pile', 'Supplement', b.supp, -49.6, -36.6, { ry: Math.PI / 2 }); supply('b', -43.4, -38.6, 6.4);
    card(b.captain, CC, zb1, { label: 'Bot Captain' }); pool('b', CC, zb1); pile('b:deck', 'Bot deck', 'Deck', b.deck, CC, zb2);
    row([...group(b.duty, 'Duty Officer'), ...group(b.status, 'Status'), ...group(b.locs, locLabel), ...group(b.fleet, shipLabel)], R0, 40, zb1); if(!b.locs.length && !b.fleet.length && !b.duty.length) text('bempty', "The Bot's controlled area", 4, zb1, { w: 40 });
    row(group(b.staging, 'Staging'), R0, 38, zb2); if(!b.staging.length) text('bstag', "The Bot's Staging area", 4, zb2, { size: 1.3, w: 40 });
    ui.acc.forEach((c, i) => { put({ id: 'acc' + i, kind: 'card', w: 5.75, h: 9.8, face: imgOf(c.k), back: backOf(c.k) || BLANK, down: !!c.back, x: 45.4 + i * 6.5, z: zb1 + .1, y: base, hit: true, data: { k: c.k, back: !!c.back } }); });
    pile('b:discard', 'Bot discard pile', 'Discard', b.discard, END, zb2, { up: true }); pile('b:log', "Bot's Captain's Log", 'Log', b.log, END - 7.6, zb2, { up: true });
    for(const u of b.fleet) if(!used.has('ship:' + u)) { const h = items.find(q => q.id === 'c:' + u); if(h) stand(u, 'b', h.x, h.y + T, h.z - 2); }
  }

  // --- your hand
  p.hand.forEach((u, i) => put({ id: 'c:' + u, uid: u, kind: 'card', face: face(u), back: back(u), hand: { i, n: p.hand.length }, hit: true, drag: ui.canDrag, data: { card: u, list: p.hand }, glow: glowOf(u), dim: picking && p.hand.some(q => ui.pick.cards.has(q)) && !ui.pick.cards.has(u) }));
  // --- a question answered on the table: what can be chosen glows, what is ticked carries a tick
  if(picking) for(const it of items){
    const d = it.data || {}, key = it.zone ? ui.pick.piles.get(it.zone) : ui.pick.cards.get(d.card); if(key == null) continue;
    const got = ui.picked.includes(key); Object.assign(it, { hit: true, glow: got ? theme.hot : theme.pick, pulse: !got, mark: got && it.kind === 'card', data: { ...d, pick: key } });
  }
  return items;
}

// what the camera should show now: everything you can choose on the table, below the question; in the Bot's turn the cards, piles and ships its last card changed
function focusOf(G, ui, items){
  const on = new Map(items.map(it => [it.id, it])), lies = id => on.has(id) && !on.get(id).hand && !on.get(id).show, held = items.some(it => it.show);
  if(ui.pick) return { ids: items.filter(it => it.data && it.data.pick != null && it.kind !== 'stand' && lies(it.id)).map(it => it.id), all: true, area: [-.92, .92, -.42, .6] };
  if(G.active !== 'b' || G.result) return null; const p = G.fx && G.fx.prompt; if(!p || !p.botStep || !p.done) return { ids: [] };
  const zones = zoneMap(G), ids = new Set(); for(const u of [p.src, ...(p.lines || []).map(l => l.card)]) if(u && G.inst[u]) for(const id of ['c:' + u, 'ship:' + u, 'c:' + G.inst[u].at, ...(on.has('c:' + u) ? [] : ['z:' + zones.get(String(u))])]) if(lies(id)) ids.add(id);
  return { ids: [...ids], held };
}

let hoverT = 0;
export function Table3D({ G, ui, h, bar, end, children }){
  const skin = THEMES[S.prefs.skin] ? S.prefs.skin : 'console', theme = THEMES[skin];
  const items = layout(G, ui, theme, skin);
  const cfg = {
    size: SIZE, views: VIEWS, font: "Barlow, 'Arial Narrow', sans-serif", paint, artSize, onArt: f => later.add(f), offArt: f => later.delete(f), bank: [55, -2], dealFrom: 'p:deck', handSize: .235, showSize: .5, showX: -.4, showY: .26,
    anim: motionOn, follow: () => S.prefs.follow3d !== false, clear: [[-.12, .94], [-.12, .94]], fan: () => S.prefs.fan !== false,
    onHover(it, x, y, box){ clearTimeout(hoverT); hidePeek(); const d = it && it.data; if(!d || it.show || !(d.card || d.k)) return; const k = d.k || G.inst[d.card].k; hoverT = setTimeout(() => showPeek(k, d.back, box()), 340); },
    onClick(it){ clearTimeout(hoverT); hidePeek(); const d = it.data || {}, g = S.G;
      const at = it.kind === 'stand' && ui.pick ? ui.pick.cards.get(g.inst[d.card].at) : null;   // a ship in front of the LOCATION to pick
      if(d.pick != null) h.pick(d.pick); else if(at != null) h.pick(at);
      else if(d.pile && !d.only) h.pile(d.pile);
      else if(d.card && g.inst[d.card]){ S.ui.zoom = { k: g.inst[d.card].k, uid: d.card, list: d.list && d.list.length > 1 ? d.list.map(u => ({ uid: u, k: g.inst[u].k })) : null }; emit(); }
      else if(d.k){ S.ui.zoom = d.back ? { k: d.k, back: true } : { k: d.k }; emit(); }
      else if(d.board) h.board(d.board); },
    onDrop(it){ if(it.data && it.data.card) h.play(it.data.card); },
  };
  return <Table3DHost key={G.gid} cfg={cfg} data={{ items, zones: zoneMap(G), theme, focus: focusOf(G, ui, items), turn: G.result ? null : G.active === 'b' ? 'bot' : 'you' }} views={G.opts.cadet ? TABS.slice(0, 4) : TABS} label="3D table. Use the 2D table for a keyboard or a screen reader."
    onFail={msg => { S.prefs.view3d = false; savePrefs(); toast(msg); }} bar={bar} end={end} follow={{ on: S.prefs.follow3d !== false, set: v => { S.prefs.follow3d = v; savePrefs(); } }}>{children}</Table3DHost>;
}
