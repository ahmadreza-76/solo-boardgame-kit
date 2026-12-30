// The smallest complete use of the 3D table: a made-up game with a deck, a market, a hand, cubes and an opponent.
// It is both a starter to copy (layout, focusOf, cfg) and the test bed for table3d.js: see build.mjs and smoke.cjs beside it.
import { render } from 'preact';
import { useReducer } from 'preact/hooks';
import { Table3DHost } from '../Host.jsx';

// ---- a tiny game: plain JSON state, cards are ids, inst says which printed card each one is
const S = { follow: true, n: 0, log: [], G: null };
const inst = Object.fromEntries(Array.from({ length: 24 }, (_, i) => ['u' + i, { k: i }])), all = Object.keys(inst);
S.G = { p: { deck: all.slice(8, 18), hand: all.slice(0, 5), play: [], discard: [], coins: 3 }, m: { market: all.slice(5, 8), supply: all.slice(18, 22) }, b: { play: all.slice(22, 24), deck: ['x1', 'x2', 'x3'] }, track: 0, ask: null, inst };
for(const x of S.G.b.deck) S.G.inst[x] = { k: 0 };
let emit = () => {};
const act = f => { f(S.G); S.n++; emit(); };
const cut = (a, u) => { const i = a.indexOf(u); if(i >= 0) a.splice(i, 1); return i >= 0; };
const GAME = {
  draw: G => { if(!G.p.deck.length) G.p.deck = G.p.discard.splice(0); const u = G.p.deck.pop(); if(u) G.p.hand.push(u); },
  play: (G, u) => { if(cut(G.p.hand, u)){ G.p.play.push(u); G.track = Math.min(9, G.track + 1); G.p.coins++; } },
  ask: G => { G.ask = { title: 'Take a card from the market', cards: G.m.market.slice() }; },
  take: (G, u) => { cut(G.m.market, u); G.p.discard.push(u); G.p.coins = Math.max(0, G.p.coins - 2); const n = G.m.supply.pop(); if(n) G.m.market.push(n); G.ask = null; },
  tidy: G => { G.p.discard.push(...G.p.play.splice(0)); },
};
// where each card is: the engine uses it to fly cards out of and into piles (in an app: zoneMap in motion.js)
const zoneMap = G => { const m = new Map(); for(const s of ['p', 'm', 'b']) for(const k in G[s]) if(Array.isArray(G[s][k])) for(const u of G[s][k]) m.set(u, s + ':' + k); return m; };

// ---- pictures: a real game uses its own card images here ('img/f_12.webp'); 'art:<name>' is painted once by paint()
const hue = k => (k * 47) % 360;
function paint(name, c, w, h){
  let m; const text = (t, x, y, px) => { c.font = `700 ${px}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y); };
  if((m = /^card(\d+)$/.exec(name))){ c.fillStyle = '#f4efe4'; c.fillRect(0, 0, w, h); c.fillStyle = `hsl(${hue(+m[1])} 55% 45%)`; c.fillRect(w * .07, h * .16, w * .86, h * .44); c.fillStyle = '#222'; text('Card ' + m[1], w / 2, h * .09, w * .1); text('+1 coin, +1 track', w / 2, h * .75, w * .08); }
  else if(name === 'back'){ c.fillStyle = '#27406b'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c9973b'; c.lineWidth = w * .03; c.strokeRect(w * .08, w * .08, w * .84, h - w * .16); }
  else if(name === 'track'){ c.fillStyle = '#ddd6c6'; c.fillRect(0, 0, w, h); for(let i = 0; i < 10; i++){ c.fillStyle = '#fff'; c.fillRect(w * (.02 + i * .097), h * .15, w * .085, h * .7); c.fillStyle = '#333'; text(String(i), w * (.0625 + i * .097), h * .5, h * .4); } }
  else if(name === 'coin'){ c.fillStyle = '#e5b93c'; c.fillRect(0, 0, w, h); c.fillStyle = '#6b4a00'; text('1', w / 2, h * .54, h * .6); }
  else if(name === 'tick'){ c.fillStyle = '#2f7d4b'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; text('✓', w / 2, h / 2, h * .7); }
}
const artSize = n => n.startsWith('card') || n === 'back' ? [630, 880] : n === 'track' ? [2000, 200] : [256, 256];

// ---- the layout: a flat list of things in cm. The same thing keeps the same id for its whole life
const THEME = { room: 'study', bg: '#1c120b', table: '#5a351c', grain: 'wood', rim: '#2e190b', trim: '#c9973b', you: '#1f4a33', bot: '#5a211d', mid: '#26402f', ink: '#f3e3bd', fx: '#ffd98a' };
const VIEWS = { table: { x0: -40, x1: 40, z0: -30, z1: 28 }, market: { x0: -20, x1: 20, z0: -10, z1: 6 }, mine: { x0: -40, x1: 40, z0: 8, z1: 28, tilt: 1.12 } };
const base = .1;
function layout(G){
  const items = [], put = it => items.push(it), face = u => 'art:card' + G.inst[u].k, open = u => G.ask && G.ask.cards.includes(u);
  const text = (id, t, x, z) => put({ id: 't:' + id, kind: 'text', text: t, x, z, y: .1, size: 1.6, color: THEME.ink });
  const mat = (id, z, h, color) => put({ id: 'mat:' + id, kind: 'mat', x: 0, z, w: 82, h, color, trim: THEME.trim });
  const card = (u, x, z) => put({ id: 'c:' + u, uid: u, kind: 'card', face: face(u), back: 'art:back', x, z, y: base, hit: true, data: { card: u, pick: open(u) }, glow: open(u) ? '#63e08a' : null, pulse: open(u) });
  const pile = (zone, label, uids, x, z, up) => { const top = uids[uids.length - 1]; put({ id: 'z:' + zone, zone, kind: 'deck', n: uids.length, face: top && up ? face(top) : top ? 'art:back' : null, back: top ? 'art:back' : null, x, z, y: base, hit: true, data: { pile: zone, tip: [label, uids.length] } }); text(zone, `${label} ${uids.length}`, x, z + 5.4); };
  mat('you', 18, 24, THEME.you); mat('mid', -3, 15, THEME.mid); mat('bot', -21, 17, THEME.bot);
  pile('m:supply', 'Supply', G.m.supply, -20, -3); G.m.market.forEach((u, i) => card(u, -10 + i * 7.4, -3));
  put({ id: 'track', kind: 'board', img: 'art:track', w: 30, h: 3, x: 18, z: 9, y: base }); put({ id: 'cube', kind: 'cube', color: '#2f9be6', x: 18 - 15 + 1.9 + G.track * 2.91, z: 9, y: base + .22 });
  pile('p:deck', 'Deck', G.p.deck, -34, 18); pile('p:discard', 'Discard', G.p.discard, 34, 18, true); G.p.play.forEach((u, i) => card(u, -24 + i * 7.4, 19));
  for(let i = 0; i < G.p.coins; i++) put({ id: 'coin' + i, kind: 'token', shape: 'disc', r: 1, tex: 'art:coin', edge: '#a87f1c', x: -34 + (i % 6) * 2.3, y: base + Math.floor(i / 6) * .2, z: 9 });
  pile('b:deck', 'Opponent', G.b.deck, -34, -21); G.b.play.forEach((u, i) => card(u, -24 + i * 7.4, -21));
  G.p.hand.forEach((u, i) => put({ id: 'c:' + u, uid: u, kind: 'card', face: face(u), back: 'art:back', hand: { i, n: G.p.hand.length }, hit: true, drag: !G.ask, data: { card: u } }));
  return items;
}
// what the camera should show now; null: nothing special, back to the player's own view
const focusOf = G => G.ask ? { ids: G.ask.cards.map(u => 'c:' + u), all: true, area: [-.92, .92, -.42, .6] } : null;

function App(){
  const [, force] = useReducer(n => n + 1, 0); emit = force; const G = S.G;
  const cfg = {
    size: [92, 68], views: VIEWS, paint, artSize, bank: [44, 0], dealFrom: 'p:deck',
    anim: () => !new URLSearchParams(location.search).has('still'), follow: () => S.follow, fan: () => true,   // Host needs anim and fan
    onHover(){},   // an app shows its large preview here, placed with besideCard() from preview.js
    onClick(it){ const d = it.data || {}; if(d.pick) act(G => GAME.take(G, d.card)); else if(d.pile === 'p:deck') act(GAME.draw); else { S.log.push(it.id); emit(); } },
    onDrop(it){ act(G => GAME.play(G, it.data.card)); },
  };
  const btn = (label, f) => <button class="t3-side-btn" onClick={f}>{label}</button>;
  return <Table3DHost cfg={cfg} data={{ items: layout(G), zones: zoneMap(G), theme: THEME, focus: focusOf(G), turn: 'you' }} views={[['table', 'Table', '1'], ['market', 'Market', '2'], ['mine', 'You', '3']]} label="3D table"
    follow={{ on: S.follow, set: v => { S.follow = v; emit(); } }} onFail={m => { document.body.dataset.fail = m; }}
    bar={<>{btn('Draw', () => act(GAME.draw))}{btn('Take a card', () => act(GAME.ask))}{btn('Clean up', () => act(GAME.tidy))}</>}>
    {G.ask && <div class="t3-ask"><div class="prompt t3-pick"><b>{G.ask.title}</b><div>Click a glowing card</div></div></div>}
  </Table3DHost>;
}
window.__demo = S; render(<App />, document.getElementById('app'));
