// 3D tabletop engine (three.js). It knows nothing about the game: the app hands it a list of things on the table
// ("items") after every change, and the engine works out what appeared, moved, turned over or left, and animates it.
// Shared by every game app: it knows no game. Fix it here too when you fix it in an app.
// Built as its own bundle (t3d.js) and loaded only when the 3D table is opened, see src/ui/Table3D.jsx.
//
// 1 unit = 1 cm. +x right, +y up, +z towards the player. An item:
//   { id, kind, x, z, y = 0, ry = 0, s = 1, ... }
//   uid    the game card it shows. When a card enters or leaves the table it flies from / to the pile it was in / went to
//   zone   on piles: the zone name those flights look for
//   hit    can be hovered and clicked;  drag  can be dragged from the hand
//   glow   colour of a glowing outline;  dim  darkened;  mark  small tick badge (picked)
//   badge  { tex, edge, x, z } a round badge lying on it, x / z from its middle
//   fx     how it travels: 'warp' (dash with a light trail) · 'beam' (fades out here and in there, in a column of light)
//   from   id of the thing it comes from when it is new;  flip  a new board tile turns over into place;  pulse  its glow breathes
//   hand   { i, n } held in front of the camera;  show  { i, n } held up big in the middle (the card being resolved)
// kinds: card { face, back, down, w, h } · deck { n, face, back, down, w, h } · mat { w, h, color, trim, img } ·
//   board { w, h, img } · token { shape, r, tex, edge, th } · cut { img, h, th } (cardboard cut to the picture's outline) ·
//   stand { img, h, base } (the same, standing in a plastic foot) · cube { color, r } · crystal · bar · die { v, roll } ·
//   text { text, size, color, w }
// Next to the items: focus (see "the camera follows the game") and theme, whose room (src/three/room.js) stands around the table.
// Pictures are urls, or "art:<name>" painted by cfg.paint(name, ctx, w, h) at cfg.artSize(name).
import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeRoom } from './room.js';

export const CARD_T = 0.05;            // card thickness (a little more than real, so piles read as piles)
const FOV = 34, HAND_D = 12;           // the hand is held this far from the camera, nearer than anything on the table
const MOVE = 560;                      // ms for a card to cross the table
const Y = new T.Vector3(0, 1, 0), X = new T.Vector3(1, 0, 0), Z = new T.Vector3(0, 0, 1);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// ---------------------------------------------------------------- shapes
// a flat piece cut from cardboard: outline (points x,z), thickness 1 (scaled later). Material groups: 0 top, 1 bottom, 2 edge.
function slab(pts){
  if(T.ShapeUtils.area(pts) < 0) pts = pts.slice().reverse();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for(const p of pts){ x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const w = x1 - x0, h = y1 - y0, pos = [], nor = [], uv = [], idx = [], n = pts.length;
  const g = new T.BufferGeometry(); const tri = T.ShapeUtils.triangulateShape(pts, []);
  // points are x right / y up on the picture; on the table the picture's top points away from the player (-z)
  for(const side of [1, -1]){
    const b = pos.length / 3;
    for(const p of pts){ pos.push(p.x, side / 2, -p.y); nor.push(0, side, 0); const u = (p.x - x0) / w; uv.push(side > 0 ? u : 1 - u, (p.y - y0) / h); }
    const s = idx.length; for(const t of tri) side > 0 ? idx.push(b + t[0], b + t[1], b + t[2]) : idx.push(b + t[0], b + t[2], b + t[1]);
    g.addGroup(s, idx.length - s, side > 0 ? 0 : 1);
  }
  const s = idx.length; let len = 0;
  for(let i = 0; i < n; i++){
    const a = pts[i], c = pts[(i + 1) % n], dx = c.x - a.x, dy = c.y - a.y, L = Math.hypot(dx, dy) || 1, b = pos.length / 3;
    for(const [p, y, l] of [[a, .5, len], [a, -.5, len], [c, .5, len + L], [c, -.5, len + L]]){ pos.push(p.x, y, -p.y); nor.push(dy / L, 0, dx / L); uv.push(l, y + .5); }
    idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); len += L;
  }
  g.addGroup(s, idx.length - s, 2);
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
const roundRect = (w, h, r) => { const p = []; for(const [cx, cy, a] of [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]]) for(let i = 0; i <= 6; i++){ const t = (a + i / 6) * Math.PI / 2; p.push(new T.Vector2(cx + Math.cos(t) * r, cy + Math.sin(t) * r)); } return p; };
const ngon = (n, r, rot) => Array.from({ length: n }, (_, i) => { const a = rot + i / n * Math.PI * 2; return new T.Vector2(Math.cos(a) * r, Math.sin(a) * r); });
const SHAPES = { disc: r => ngon(40, r, 0), oct: r => ngon(8, r * 1.06, Math.PI / 8), square: r => roundRect(r * 1.9, r * 1.9, r * .16), pent: r => ngon(5, r * 1.1, Math.PI / 2), hex: r => ngon(6, r * 1.05, 0) };

// outline of the biggest opaque area of a picture, as points in 0..1 (y up): walks along the pixel edges, then smooths
function outline(img){
  const k = Math.min(1, 220 / Math.max(img.width, img.height)), w = Math.max(2, Math.round(img.width * k)), h = Math.max(2, Math.round(img.height * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data; const on = (i, j) => i >= 0 && j >= 0 && i < w && j < h && d[(j * w + i) * 4 + 3] > 110;
  const next = new Map(), W = w + 1; const add = (a, b, e, f) => { const s = b * W + a; (next.get(s) || next.set(s, []).get(s)).push(f * W + e); };
  for(let j = 0; j < h; j++) for(let i = 0; i < w; i++) if(on(i, j)){ if(!on(i, j - 1)) add(i, j, i + 1, j); if(!on(i + 1, j)) add(i + 1, j, i + 1, j + 1); if(!on(i, j + 1)) add(i + 1, j + 1, i, j + 1); if(!on(i - 1, j)) add(i, j + 1, i, j); }
  let best = null, bestA = 0;
  while(next.size){
    const s0 = next.keys().next().value; const loop = []; let s = s0, g = 0;
    do { const o = next.get(s); if(!o) break; loop.push([s % W, Math.floor(s / W)]); const t = o.pop(); if(!o.length) next.delete(s); s = t; } while(s !== s0 && ++g < 1e5);
    let a = 0; for(let i = 0; i < loop.length; i++){ const p = loop[i], q = loop[(i + 1) % loop.length]; a += p[0] * q[1] - q[0] * p[1]; }
    if(Math.abs(a) > bestA){ bestA = Math.abs(a); best = loop; }
  }
  if(!best || best.length < 8) return null;
  const n = best.length, sm = best.map((_, i) => { let a = 0, b = 0; for(let j = -2; j <= 2; j++){ const p = best[(i + j + n) % n]; a += p[0]; b += p[1]; } return new T.Vector2(a / 5, b / 5); });
  // drop points that lie on a straight run
  const out = []; let last = sm[0]; out.push(last);
  for(let i = 1; i < n - 1; i++){ const p = sm[i], q = sm[(i + 3) % n]; const L = q.distanceTo(last) || 1; const off = Math.abs((q.x - last.x) * (last.y - p.y) - (last.x - p.x) * (q.y - last.y)) / L; if(off > .35 || p.distanceTo(last) > 14){ out.push(p); last = p; } }
  return out.map(p => new T.Vector2(p.x / w, 1 - p.y / h));
}

// ---------------------------------------------------------------- the table
export function createTable(host, cfg = {}){
  const R = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const aniso = R.capabilities.getMaxAnisotropy();
  R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.shadowMap.autoUpdate = false;
  const cv = R.domElement; cv.className = 't3-canvas'; host.appendChild(cv);
  const scene = new T.Scene(); const cam = new T.PerspectiveCamera(FOV, 1, .5, 1000);
  const pm = new T.PMREMGenerator(R); const envRT = pm.fromScene(new RoomEnvironment(), .04); scene.environment = envRT.texture; pm.dispose();
  const hemi = new T.HemisphereLight(0xffffff, 0x8a7a66, .7); scene.add(hemi);
  const sun = new T.DirectionalLight(0xffffff, 2.1); sun.castShadow = true; scene.add(sun, sun.target);
  sun.shadow.mapSize.set(Math.min(4096, R.capabilities.maxTextureSize), Math.min(4096, R.capabilities.maxTextureSize)); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 3;
  let dirty = true, dead = false, raf = 0, first = true, theme = {};
  const anim = () => !cfg.anim || cfg.anim();
  const redraw = () => { dirty = true; };

  // ------------ pictures and materials (shared, freed when nothing on the table uses them any more)
  const pics = new Map();   // key -> { tex, img, ready: Promise, used }
  function pic(key){
    let p = pics.get(key); if(p){ p.used = tick; return p; }
    p = { used: tick, tex: new T.Texture(), img: null }; pics.set(key, p);
    p.tex.colorSpace = T.SRGBColorSpace; p.tex.anisotropy = aniso;
    if(key.startsWith('art:')){
      const c = document.createElement('canvas'); [c.width, c.height] = cfg.artSize ? cfg.artSize(key.slice(4)) : [256, 256]; const x = c.getContext('2d'); if(cfg.paint) cfg.paint(key.slice(4), x, c.width, c.height);
      p.img = c; p.tex.image = c; p.tex.needsUpdate = true; p.ready = Promise.resolve(p); return p;
    }
    p.ready = new Promise(done => { const im = new Image(); im.decoding = 'async'; im.onload = () => { if(dead) return; p.img = im; p.tex.image = im; p.tex.needsUpdate = true; for(const m of p.wait || []){ m.map = p.tex; m.color.set(m.userData.tint); m.needsUpdate = true; } p.wait = null; redraw(); done(p); }; im.onerror = () => { redraw(); done(p); }; im.src = key; });
    p.wait = []; return p;
  }
  const mats = new Map();
  // Printed cardboard shows the picture's own colours, exactly as in the 2D game: the lamps never brighten or tint it,
  // only a shadow darkens it. The small negative bias keeps the print on small cards crisp.
  const PRINT = sh => {
    const put = (a, b) => { if(!sh.fragmentShader.includes(a)) throw new Error('3D: shader changed, no ' + a); sh.fragmentShader = sh.fragmentShader.replace(a, b); };
    put('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>');
    put('#include <map_fragment>', '#ifdef USE_MAP\n diffuseColor *= texture2D(map, vMapUv, -0.6);\n#endif');
    put('#include <opaque_fragment>', 'outgoingLight = diffuseColor.rgb * mix(0.5, 1.0, getShadowMask());\n#include <opaque_fragment>');
  };
  function picMat(key, dim){
    const id = (dim ? 'd|' : 'n|') + key; const had = mats.get(id); const p = pic(key); if(had) return had;
    const tint = dim ? 0x808080 : 0xffffff;
    const m = new T.MeshLambertMaterial({ color: 0x39404a }); m.onBeforeCompile = PRINT; m.customProgramCacheKey = () => 'print';
    m.userData = { tint, pic: key };
    if(p.img){ m.map = p.tex; m.color.set(tint); } else p.wait.push(m);
    mats.set(id, m); return m;
  }
  function flat(color, o = {}){ const id = 'c|' + color + JSON.stringify(o); let m = mats.get(id); if(!m) mats.set(id, m = new T.MeshStandardMaterial({ color, roughness: .8, metalness: 0, envMapIntensity: .4, ...o })); return m; }
  const paperTex = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 16; const x = c.getContext('2d'); x.fillStyle = '#e9e3d6'; x.fillRect(0, 0, 4, 16); x.fillStyle = '#8f8676'; x.fillRect(0, 0, 4, 5); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = aniso; return t; })();
  const edgeMats = new Map();
  function pileEdge(n){ const k = Math.min(60, n); let m = edgeMats.get(k); if(!m){ const t = paperTex.clone(); t.repeat.set(1, k); t.needsUpdate = true; edgeMats.set(k, m = new T.MeshStandardMaterial({ map: t, roughness: .9, envMapIntensity: .3 })); } return m; }

  const geos = new Map(); const geo = (id, f) => { let g = geos.get(id); if(!g) geos.set(id, g = f()); return g; };
  const cardGeo = (w, h) => geo(`card${w}x${h}`, () => slab(roundRect(w, h, .32)));

  // text printed on the table
  function textTex(t, color, bold){
    const id = 'text|' + color + bold + t; let p = pics.get(id); if(p){ p.used = tick; return p; }
    const c = document.createElement('canvas'); let x = c.getContext('2d'); const f = `${bold ? 700 : 600} 72px ${cfg.font || 'Inter, system-ui, sans-serif'}`; x.font = f; const w = Math.ceil(x.measureText(t).width) + 24;
    c.width = w; c.height = 100; x = c.getContext('2d'); x.font = f; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillStyle = color; x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = theme.light ? 0 : 8; x.fillText(t, w / 2, 52);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = aniso; p = { used: tick, tex, img: c, ratio: w / 100, text: true }; pics.set(id, p); return p;
  }
  // a soft glowing frame
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.shadowColor = '#fff'; x.shadowBlur = 14; x.strokeStyle = '#fff'; x.lineWidth = 7; x.strokeRect(20, 20, 88, 88); x.strokeRect(20, 20, 88, 88); return new T.CanvasTexture(c); })();
  const glowMats = new Map(); const glowMat = (c, p) => { const id = c + (p ? '|p' : ''); let m = glowMats.get(id); if(!m) glowMats.set(id, m = new T.MeshBasicMaterial({ map: glowTex, color: c, transparent: true, depthWrite: false, toneMapped: false })); return m; };
  // nine-slice frame, so the glow is equally thick on every size
  const glowGeo = (w, h) => geo(`glow${w}x${h}`, () => { const b = 1.05, xs = [-w / 2 - b * .55, -w / 2 + b * .45, w / 2 - b * .45, w / 2 + b * .55], ys = [h / 2 + b * .55, h / 2 - b * .45, -h / 2 + b * .45, -h / 2 - b * .55], us = [.02, .32, .68, .98]; const pos = [], uv = [], idx = [];
    for(let j = 0; j < 4; j++) for(let i = 0; i < 4; i++){ pos.push(xs[i], 0, -ys[j]); uv.push(us[i], 1 - us[j]); }
    for(let j = 0; j < 3; j++) for(let i = 0; i < 3; i++){ if(i === 1 && j === 1) continue; const a = j * 4 + i; idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; });

  // ------------ building the things
  const CW = 6.3, CH = 8.8;
  const mesh = (g, m, shadow = true) => { const o = new T.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; return o; };
  const sizeOf = it => it.kind === 'card' || it.kind === 'deck' ? [it.w || CW, it.h || CH] : it.kind === 'board' || it.kind === 'mat' ? [it.w, it.h] : null;
  // what decides whether a thing must be rebuilt (its look) and not just moved
  const lookOf = it => { const { x, y, z, ry, s, fx, from, flip, pulse, glow, hit, drag, hand, show, uid, zone, down, roll, v, data, ...rest } = it; return JSON.stringify(rest); };
  function build(o){
    const it = o.it, g = o.body; g.clear(); o.hh = 0;
    const th = it.kind === 'card' ? CARD_T : 0;
    if(it.kind === 'card'){ const [w, h] = sizeOf(it); const m = mesh(cardGeo(w, h), [picMat(it.face, it.dim), picMat(it.back || it.face, it.dim), flat('#e6e0d3')]); m.scale.y = th; g.add(m); o.hh = th / 2; }
    else if(it.kind === 'deck'){
      const [w, h] = sizeOf(it); const n = Math.max(0, it.n);
      if(!n){ const m = mesh(geo(`slot${w}x${h}`, () => slab(roundRect(w, h, .32))), flat('#000', { transparent: true, opacity: .22, depthWrite: false }), false); m.scale.y = .01; g.add(m); o.hh = .01; }
      else { const t = n * CARD_T; const top = picMat(it.face), m = mesh(cardGeo(w, h), [top, picMat(it.back || it.face), n > 1 ? pileEdge(n) : flat('#e6e0d3')]); m.scale.y = t; g.add(m); o.hh = t / 2; o.fd = it.face === it.back; }
    }
    else if(it.kind === 'mat'){
      const r = it.r == null ? 1.2 : it.r;
      if(it.trim){ const m = mesh(geo(`mat${it.w + .7}x${it.h + .7}|${r}`, () => slab(roundRect(it.w + .7, it.h + .7, r + .3))), flat(it.trim, { roughness: .45, metalness: theme.trimMetal ?? .6 }), false); m.scale.y = .1; m.position.y = -.05; g.add(m); }
      const m = mesh(geo(`mat${it.w}x${it.h}|${r}`, () => slab(roundRect(it.w, it.h, r))), it.img ? picMat(it.img) : feltMat(it.color), false); m.scale.y = .16; g.add(m); o.hh = .02;
    }
    else if(it.kind === 'board'){ const m = mesh(geo(`board${it.w}x${it.h}`, () => slab(roundRect(it.w, it.h, it.r ?? .5))), [picMat(it.img), flat('#d9d4c8'), flat('#cfc8b8')]); m.scale.y = it.th || .22; g.add(m); o.hh = (it.th || .22) / 2; }
    else if(it.kind === 'token'){ const th = it.th || .2; const m = mesh(geo(`tok${it.shape}${it.r}`, () => slab(SHAPES[it.shape || 'disc'](it.r))), [picMat(it.tex, it.dim), picMat(it.tex, it.dim), flat(it.edge || '#b9ad96', it.metal ? { metalness: .9, roughness: .35, envMapIntensity: 1 } : {})]); m.scale.y = th; g.add(m); o.hh = th / 2; }
    else if(it.kind === 'cut' || it.kind === 'stand'){
      const p = pic(it.img); const k = o.build = {};   // the outline needs the picture first
      const th = it.th || .2; o.hh = it.kind === 'cut' ? th / 2 : 0;
      p.ready.then(() => { if(dead || o.build !== k || !p.img) return;
        const ratio = p.img.width / p.img.height; const gg = geo('cut' + it.img, () => { const pts = outline(p.img) || roundRect(1, 1, .05).map(q => new T.Vector2(q.x + .5, q.y + .5)); const s = slab(pts.map(q => new T.Vector2((q.x - .5) * ratio, q.y - .5)));
          // the picture is fitted to the whole image, not to the outline's own box
          const u = s.attributes.uv, ps = s.attributes.position; for(let i = 0; i < u.count; i++) if(Math.abs(s.attributes.normal.getY(i)) > .5) u.setXY(i, ps.getX(i) / ratio + .5, -ps.getZ(i) + .5); s.computeBoundingBox(); return s; });
        const m = mesh(gg, [picMat(it.img, it.dim), picMat(it.img, it.dim), flat(it.edge || '#1b1e24')]); m.scale.set(it.h, th, it.h);
        if(it.kind === 'stand'){ const low = gg.boundingBox.max.z * it.h; m.rotation.x = Math.PI / 2; m.position.y = low + .12; 
          const foot = mesh(geo('foot', () => slab(roundRect(2.5, 1.5, .5))), flat(it.base || '#dfe6ee', { roughness: .25, envMapIntensity: .9 })); foot.scale.y = .26; foot.position.y = .13; g.add(foot);
          const grip = mesh(geo('grip', () => new T.BoxGeometry(1.5, .5, .55)), flat(it.base || '#dfe6ee', { roughness: .25, envMapIntensity: .9 })); grip.position.y = .42; g.add(grip); }
        g.add(m); tagHits(o); shadows(); redraw(); });
    }
    else if(it.kind === 'cube'){ const r = it.r || .8; const m = mesh(geo('cube' + r, () => new RoundedBoxGeometry(r, r, r, 3, r * .12)), flat(it.color, { roughness: .38, envMapIntensity: .8 })); g.add(m); o.hh = r / 2; }
    else if(it.kind === 'crystal'){ const mt = flat('#f08fd8', { roughness: .12, metalness: .05, envMapIntensity: 1.3, flatShading: true, emissive: '#a8327f', emissiveIntensity: .28 }); const m = mesh(geo('crystal', crystal), mt); g.add(m); }
    else if(it.kind === 'bar'){ const m = mesh(geo('bar', () => { const b = new T.BoxGeometry(1.7, .55, .85); const p = b.attributes.position; for(let i = 0; i < p.count; i++) if(p.getY(i) > 0){ p.setX(i, p.getX(i) * .84); p.setZ(i, p.getZ(i) * .66); } const f = b.toNonIndexed(); f.computeVertexNormals(); return f; }), flat('#e9bf3c', { metalness: .92, roughness: .3, envMapIntensity: 1.25, emissive: '#5a3c00', emissiveIntensity: .35 })); g.add(m); o.hh = .275; }
    else if(it.kind === 'die'){ const m = mesh(geo('die', () => new RoundedBoxGeometry(1.7, 1.7, 1.7, 4, .22)), [3, 4, 1, 6, 2, 5].map(n => picMat('art:die' + n))); g.add(m); o.hh = .85; }
    else if(it.kind === 'text'){ const p = textTex(it.text, it.color || '#fff', it.bold !== false); const h = it.size || 1.1; const w = Math.min(h * p.ratio, it.w || 99); const m = new T.Mesh(geo('plane', () => new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), new T.MeshBasicMaterial({ map: p.tex, transparent: true, depthWrite: false, toneMapped: false })); m.scale.set(w, 1, w / p.ratio); m.position.y = .03; m.renderOrder = 2; g.add(m); o.pic = p; }
    if(it.mark){ const m = mesh(geo('tick', () => slab(SHAPES.disc(1.1))), [picMat('art:tick'), picMat('art:tick'), flat('#2f7d4b')]); m.scale.y = .12; m.position.y = o.hh + .1; g.add(m); }
    if(it.badge){ const m = mesh(geo('badge', () => slab(SHAPES.disc(1.25))), [picMat(it.badge.tex), picMat(it.badge.tex), flat(it.badge.edge || '#b9ad96')]); m.scale.y = .16; m.position.set(it.badge.x, o.hh + .1, it.badge.z); g.add(m); }
    tagHits(o); o.look = lookOf(it);
  }
  const tagHits = o => o.body.traverse(m => { if(m.isMesh) m.userData.o = o; });
  function crystal(){
    const parts = [[0, 0, .42, 1.25, 0, 0], [.42, .16, .3, .85, .5, .3], [-.38, .2, .32, .95, -.45, .2], [.05, -.38, .27, .75, .1, -.55]]; const pos = [];
    for(const [x, z, r, h, tx, tz] of parts){ const g = new T.CylinderGeometry(r * .82, r, h * .72, 6, 1).toNonIndexed(); g.translate(0, h * .36, 0); const c = new T.ConeGeometry(r * .82, h * .32, 6, 1).toNonIndexed(); c.translate(0, h * .88, 0);
      const M = new T.Matrix4().makeRotationFromEuler(new T.Euler(tz, 0, -tx)).setPosition(x, 0, z); for(const q of [g, c]){ q.applyMatrix4(M); pos.push(...q.attributes.position.array); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  }
  let feltTex = null;
  function feltMat(color){
    if(!feltTex){ const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const d = x.createImageData(256, 256); for(let i = 0; i < d.data.length; i += 4){ const v = 205 + Math.random() * 50; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); feltTex = new T.CanvasTexture(c); feltTex.wrapS = feltTex.wrapT = T.RepeatWrapping; feltTex.repeat.set(5, 5); feltTex.colorSpace = T.SRGBColorSpace; feltTex.anisotropy = 4; }
    const id = 'felt|' + color; let m = mats.get(id); if(!m) mats.set(id, m = new T.MeshStandardMaterial({ color, map: feltTex, roughness: 1, envMapIntensity: .15, ...(theme.matGlass ? { transparent: true, opacity: theme.matGlass } : {}) })); return m;
  }

  // ------------ the table itself
  let furniture = new T.Group(), room = null; scene.add(furniture);
  function setTheme(t){
    if(JSON.stringify(t) === JSON.stringify(theme)) return; theme = t; clearFurniture();
    for(const [k, m] of mats) if(k.startsWith('felt|')){ m.dispose(); mats.delete(k); }
    scene.background = new T.Color(t.bg); scene.fog = t.room ? new T.Fog(t.bg, 260, 620) : new T.Fog(t.bg, 150, 330);
    hemi.color.set(t.sky || '#ffffff'); hemi.groundColor.set(t.ground || '#8a7a66'); hemi.intensity = t.hemi ?? .6; sun.intensity = t.sun ?? 1.45; sun.color.set(t.sunColor || '#fff4e2'); scene.environmentIntensity = t.env ?? .45;
    const [w, d] = cfg.size; const g = furniture;
    const topM = new T.MeshStandardMaterial({ color: t.table, roughness: t.rough ?? .55, metalness: t.metal ?? 0, envMapIntensity: .5 });
    const paint = surface(t); if(paint) { topM.map = paint; topM.color.set(t.tint || '#ffffff'); }
    const rim = new T.MeshStandardMaterial({ color: t.rim, roughness: .4, metalness: t.rimMetal ?? 0, envMapIntensity: .8 });
    const top = new T.Mesh(slab(roundRect(w, d, 3)), [topM, topM, rim]); top.scale.y = 3; top.position.y = -1.56; top.receiveShadow = true; g.add(top);
    const lip = new T.Mesh(slab(roundRect(w + 3, d + 3, 4.2)), rim); lip.scale.y = 3; lip.position.y = -1.9; lip.receiveShadow = true; g.add(lip);
    room = makeRoom(t.room, { w, d, aniso, rim: t.rim, small: R.capabilities.maxTextureSize < 8192 }); if(room) scene.add(room.g);
    const floor = room ? null : new T.Mesh(new T.CircleGeometry(420, 48).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: t.floor || t.bg, roughness: 1, envMapIntensity: .1 })); if(floor){ floor.position.y = -46; g.add(floor); }
    sun.position.set(-w * .32, 95, -d * .12 + 34); sun.target.position.set(0, 0, 0); const c = sun.shadow.camera; c.left = -w * .62; c.right = w * .62; c.top = d * .72; c.bottom = -d * .72; c.near = 20; c.far = 170; c.updateProjectionMatrix();
    for(const o of objs.values()) o.look = null; shadows(); redraw();
  }
  function clearFurniture(){ if(room){ scene.remove(room.g); room.dispose(); room = null; } for(const m of [...furniture.children]){ m.geometry.dispose(); for(const x of [].concat(m.material)){ if(x.map && x.map.userData.own) x.map.dispose(); x.dispose(); } furniture.remove(m); } }
  // painted table tops: wood planks, a star field, or a picture that repeats
  function surface(t){
    if(t.img){ const p = new T.Texture(); p.userData.own = true; const im = new Image(); im.onload = () => { if(dead) return; p.image = im; p.needsUpdate = true; redraw(); }; im.src = t.img; p.colorSpace = T.SRGBColorSpace; p.wrapS = p.wrapT = T.RepeatWrapping; p.repeat.set(t.repeat || 1, t.repeat || 1); p.anisotropy = aniso; return p; }
    if(!t.grain) return null;
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1448; const x = c.getContext('2d'); x.fillStyle = t.table; x.fillRect(0, 0, c.width, c.height);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if(t.grain === 'wood'){ const n = 9, h = c.height / n; for(let i = 0; i < n; i++){ x.save(); x.beginPath(); x.rect(0, i * h, c.width, h); x.clip(); x.fillStyle = `rgba(${rnd() > .5 ? '0,0,0' : '255,190,120'},${rnd() * .13})`; x.fillRect(0, i * h, c.width, h);
      for(let k = 0; k < 70; k++){ const y = i * h + rnd() * h, a = 3 + rnd() * 10, f = .001 + rnd() * .003, ph = rnd() * 9; x.strokeStyle = `rgba(${rnd() > .3 ? '20,8,0' : '255,200,140'},${.05 + rnd() * .13})`; x.lineWidth = .6 + rnd() * 2.4; x.beginPath(); for(let q = 0; q <= c.width; q += 32) x.lineTo(q, y + Math.sin(q * f + ph) * a); x.stroke(); }
      x.restore(); x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, i * h - 1.5, c.width, 3); } }
    else { for(let i = 0; i < 5; i++){ const gx = rnd() * c.width, gy = rnd() * c.height, r = 300 + rnd() * 600; const gr = x.createRadialGradient(gx, gy, 0, gx, gy, r); gr.addColorStop(0, t.nebula || 'rgba(70,110,200,.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, c.width, c.height); } for(let i = 0; i < 1500; i++){ x.fillStyle = `rgba(255,255,255,${rnd() * .8})`; const r = rnd() < .97 ? .4 + rnd() * .9 : 2; x.beginPath(); x.arc(rnd() * c.width, rnd() * c.height, r, 0, 7); x.fill(); } }
    const tx = new T.CanvasTexture(c); tx.userData.own = true; tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = aniso; return tx;
  }

  // ------------ camera: look-at point on the table, distance, turn and tilt
  const view = { x: 0, z: 0, d: 100, yaw: 0, tilt: 1 }; let goal = null; let viewName = 'table', moved = false;
  function placeCam(){
    const v = view, cz = Math.cos(v.tilt) * v.d, cy = Math.sin(v.tilt) * v.d; cam.position.set(v.x + Math.sin(v.yaw) * cz, cy, v.z + Math.cos(v.yaw) * cz); cam.lookAt(v.x, 0, v.z); cam.updateMatrixWorld(); redraw();
  }
  const limit = v => { const [w, d] = cfg.size; v.d = clamp(v.d, 26, 190); v.tilt = clamp(v.tilt, .32, 1.5); v.x = clamp(v.x, -w / 2, w / 2); v.z = clamp(v.z, -d / 2, d / 2); return v; };
  // (at: 0 shows it as low as it fits, .5 in the middle, 1 at the top)
  // distance at which an area of the table fits the window, above the hand (the bottom part of the picture)
  function fit(a){
    const tilt = a.tilt ?? .98, k = Math.tan(FOV * Math.PI / 360), low = a.hand === false ? .96 : .5, high = .95;   // usable height: -low..high of half the picture
    const pts = [[a.x0, a.z0], [a.x1, a.z0], [a.x0, a.z1], [a.x1, a.z1]]; const ok = (d, z) => pts.every(([px, pz]) => { const dx = px - (a.x0 + a.x1) / 2, dz = pz - z; const depth = d - dz * Math.cos(tilt), up = -dz * Math.sin(tilt); const sy = up / depth / k, sx = Math.abs(dx) / depth / k / cam.aspect; return depth > 1 && sx < .97 && sy < high && sy > -low; });
    let best = null; for(let d = 26; d < 190 && !best; d += 1.5){ const zs = []; for(let z = a.z0 - 50; z <= a.z1 + 30; z += .5) if(ok(d, z)) zs.push(z); if(zs.length >= (a.at == null ? 1 : 12)) best = { d, z: zs[Math.floor((zs.length - 1) * (a.at ?? .5))] }; }
    return limit({ x: (a.x0 + a.x1) / 2, z: best ? best.z : (a.z0 + a.z1) / 2, d: best ? best.d : 170, yaw: 0, tilt });
  }
  function look(name, quick){
    const a = cfg.views[name]; if(!a) return; viewName = name; moved = false; const to = fit(a); if(intro && !quick) startIntro(); if(cfg.onView) cfg.onView(name);
    if(quick || !anim()){ Object.assign(view, to); goal = null; placeCam(); } else { goal = { from: { ...view }, to, t0: performance.now(), ms: 650 }; redraw(); }
  }

  // ------------ the camera follows the game: focus = { ids, held, all, area } names the things that matter now, the main one first (none: stay), null: nothing does.
  // all: show every one of them or else the whole table; area: the part of the picture [x0, x1, y0, y1] (-1 to 1) that is free for them.
  // It glides there only when they are not already in plain sight, and goes back to your view afterwards. Moving the camera yourself stops it.
  let lead = null, homeAt = 0, glide = null;   // lead: { home, key, off }
  const lens = Math.tan(FOV * Math.PI / 360);
  const spotIn = (v, px, pz) => { const dz = pz - v.z, depth = v.d - dz * Math.cos(v.tilt); return [(px - v.x) / depth / lens / cam.aspect, -dz * Math.sin(v.tilt) / depth / lens, depth]; };
  const inside = (v, b, r) => [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]].every(([x, z]) => { const [sx, sy, dp] = spotIn(v, x, z); return dp > 1 && sx > r[0] && sx < r[1] && sy > r[2] && sy < r[3]; });
  function frameOn(b, r){   // the nearest view that shows box b inside the part r of the picture, with the table as much in the middle as it can be
    const tilt = 1, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, my = (r[2] + r[3]) / 2; let v = null;
    for(let d = 72; d < 118; d += 2){ v = { x: cx, z: cz, d, yaw: 0, tilt }; for(let i = 0; i < 6; i++){ const [, sy, dp] = spotIn(v, cx, cz); v.z += (my - sy) * dp * lens / Math.sin(tilt); } const wide = spotIn(v, cx, cz)[2] * lens * cam.aspect, lo = b.x1 - (r[1] - .06) * wide, hi = b.x0 - (r[0] + .06) * wide;
      v.x = lo > hi ? (lo + hi) / 2 : clamp(0, lo, hi); if(inside(v, b, r)) return limit(v); }
    return null;
  }
  function follow(f){
    if(!f || (cfg.follow && !cfg.follow())){ if(lead && !homeAt){ homeAt = performance.now() + 650; redraw(); } return; }
    homeAt = 0; if(!lead) lead = { home: moved || viewName == null ? { ...view } : viewName, key: '', off: false };
    if(lead.off || intro || !f.ids.length) return; const key = f.ids.join() + !!f.held; if(key === lead.key) return; lead.key = key;
    const boxOf = ids => { let b = null; for(const id of ids){ const o = objs.get(id); if(!o || o.it.hand || o.it.show) continue; const [w, h] = sizeOf(o.it) || [3, 3], x = o.it.x, z = o.it.z; b = b || { x0: x, x1: x, z0: z, z1: z }; b.x0 = Math.min(b.x0, x - w / 2); b.x1 = Math.max(b.x1, x + w / 2); b.z0 = Math.min(b.z0, z - h / 2); b.z1 = Math.max(b.z1, z + h / 2); } return b; };
    const areaOf = b => { if(f.area) return f.area; const r = f.held ? (cfg.clear || [[-.94, -.24], [.24, .94]])[(b.x0 + b.x1) / 2 < 0 ? 0 : 1] : [-.92, .92]; return r.length > 2 ? r : [...r, -.42, .9]; };
    let b = boxOf(f.ids); if(!b) return; let area = areaOf(b), to = frameOn(b, area);
    // too far apart for one picture: the first thing named, or else the whole table
    if(!to){ const one = f.all ? null : boxOf(f.ids.slice(0, 1)); if(one){ b = one; area = areaOf(b); to = frameOn(b, area); } if(!to) to = fit(cfg.views.table); }
    if(inside(goal || glide ? (glide || goal.to) : view, b, area) && (glide || view).d < to.d * 1.25) return;
    setHover(null); goal = null; moved = true; if(cfg.onView) cfg.onView(null);
    if(!anim()){ Object.assign(view, to); placeCam(); } else { glide = to; glideV = {}; redraw(); }
  }
  let glideV = {}, glideT = 0;
  function followStep(now){
    const dt = Math.min(.05, Math.max(.001, (now - glideT) / 1000)); glideT = now;
    if(homeAt){ if(now < homeAt) return true; homeAt = 0; const { home, off, key } = lead; lead = null; glide = null; if(!off && key){ if(typeof home === 'string') look(home); else { goal = { from: { ...view }, to: home, t0: now, ms: 800 }; if(!anim()){ Object.assign(view, home); goal = null; placeCam(); } } } }
    if(!glide) return false; let far = 0;   // a damped spring, so a new target on the way does not jerk
    for(const k in glide){ const w = 5.2, x = view[k] - glide[k], q = ((glideV[k] || 0) + w * x) * dt, e = Math.exp(-w * dt); glideV[k] = ((glideV[k] || 0) - w * q) * e; view[k] = glide[k] + (x + q) * e; far = Math.max(far, Math.abs(x) * (k === 'tilt' || k === 'yaw' ? 60 : 1)); }
    if(far < .05){ Object.assign(view, glide); glide = null; } placeCam(); return true;
  }
  const letGo = () => { glide = null; if(lead) lead.off = true; };   // your own camera move wins until the moment has passed

  // ------------ poses. Things on the table have a fixed place; the hand and the shown card are placed relative to the camera
  const objs = new Map(); const leaving = new Set(); let tick = 0;
  const camPose = (x, y, d, scale, roll = 0) => ({ p: new T.Vector3(x, y, -d).applyMatrix4(cam.matrixWorld), q: cam.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(Z, roll)).multiply(new T.Quaternion().setFromAxisAngle(X, Math.PI / 2)), s: scale });
  const halfH = HAND_D * Math.tan(FOV * Math.PI / 360);
  // the hand: x, y, w, h and s are sizes on the picture (at HAND_D). A raised card stays whole on the picture, and so do the outer cards of a fanned hand
  function handSpot(i, n, up){
    const halfW = halfH * cam.aspect; const h = halfH * 2 * (cfg.handSize || .235), s = h / CH, cw = CW * s; const room = halfW * 2 * .8 - cw; const step = n > 1 ? Math.min(cw * 1.04, room / (n - 1)) : 0;
    const off = i - (n - 1) / 2, far = (n - 1) / 2; const S = up ? s * 1.75 : s; const fan = cfg.fan && !cfg.fan() ? 0 : 1, turn = Math.min(.035, .2 / n) * fan;
    const drop = q => q * q * .006 * fan * (h / .9); const raise = drop(far) + Math.sin(far * turn) * cw / 2;
    return { x: off * step, y: -halfH * .96 + CH * S / 2 + (up ? 0 : raise - drop(off)), s: S, roll: up ? 0 : -off * turn, d: HAND_D - (up ? 1 : 0) - i * .012, w: cw, h };
  }
  function target(o){
    const it = o.it;
    if(drag && drag.on && drag.o === o){ const s = handSpot(0, 1).s * 1.15; const k = (HAND_D - 2) / HAND_D; return camPose(ptr.nx * halfH * cam.aspect * k, ptr.ny * halfH * k, HAND_D - 2, s * k); }
    if(it.hand){ const h = handSpot(it.hand.i, it.hand.n, o.hover); const k = h.d / HAND_D; return camPose(h.x * k, h.y * k, h.d, h.s * k, h.roll); }
    if(it.show){ const n = it.show.n || 1, H = halfH * 2 * (it.show.size || cfg.showSize || .4), s = H / CH; const land = (it.w || CW) > (it.h || CH); return camPose((it.show.i - (n - 1) / 2) * CW * s * 1.08 + halfH * cam.aspect * (it.show.x ?? cfg.showX ?? 0), halfH * (it.show.y ?? cfg.showY ?? .3), HAND_D + .4 + it.show.i * .02, land ? s * .8 : s); }
    const q = new T.Quaternion().setFromAxisAngle(Y, it.ry || 0); if(it.down) q.multiply(new T.Quaternion().setFromAxisAngle(Z, Math.PI)); if(it.kind === 'die') q.multiply(dieQ(it.v));
    const lift = o.hover && !it.still ? .5 : 0; return { p: new T.Vector3(it.x, (it.y || 0) + o.hh * (it.s || 1) + lift, it.z), q, s: it.s || 1 };
  }
  // die: which way up shows each number (faces +x 3, -x 4, +y 1, -y 6, +z 2, -z 5)
  function dieQ(v){ const a = { 1: [X, 0], 6: [X, Math.PI], 2: [X, -Math.PI / 2], 5: [X, Math.PI / 2], 3: [Z, Math.PI / 2], 4: [Z, -Math.PI / 2] }[v] || [X, 0]; return new T.Quaternion().setFromAxisAngle(a[0], a[1]); }
  const poseNow = o => ({ p: o.g.position.clone(), q: o.g.quaternion.clone(), s: o.g.scale.x });
  const put = (o, a) => { o.g.position.copy(a.p); o.g.quaternion.copy(a.q); o.g.scale.setScalar(a.s); };
  // how: arc height, spin of the die, and more: { hops, bounce, warp, tilt }
  function go(o, from, ms, delay = 0, arc = null, spin = 0, how = null){ o.mv = { from, t0: performance.now() + delay, ms, arc, spin, ...how }; redraw(); }
  function settle(o){ o.mv = null; put(o, target(o)); }
  const pileAt = zone => { for(const o of objs.values()) if(o.it.zone === zone) return o; return null; };
  const shadows = () => { R.shadowMap.needsUpdate = true; redraw(); };

  // ------------ light: trails, beams and sweeps. Each lives for a moment on top of the table
  const lights = new Set(); const tmpQ = new T.Quaternion(), tmpV = new T.Vector3();
  const fadeTex = (() => { const c = document.createElement('canvas'); c.width = 32; c.height = 64; const x = c.getContext('2d'); for(let i = 0; i < 32; i++) for(let j = 0; j < 64; j++){ x.fillStyle = `rgba(255,255,255,${Math.pow(Math.sin((i + .5) / 32 * Math.PI), 2) * Math.pow(Math.sin((j + .5) / 64 * Math.PI), .7)})`; x.fillRect(i, j, 1, 1); } return new T.CanvasTexture(c); })();
  const ringTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 30, 64, 64, 63); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.65, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
  function light(g, tex, color, ms, delay, f){
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: tex, color, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, toneMapped: false, blending: theme.light ? T.NormalBlending : T.AdditiveBlending }));
    m.renderOrder = 5; scene.add(m); lights.add({ m, t0: performance.now() + delay, ms, f }); redraw();
  }
  const flatGeo = () => geo('plane', () => new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), wallGeo = () => geo('wall', () => new T.PlaneGeometry(1, 1));
  const glowInk = () => theme.fx || '#8fd0ff';
  // a ring that opens where something arrives
  const ring = (p, delay = 0, size = 7) => light(flatGeo(), ringTex, glowInk(), 520, delay, (m, t) => { m.position.set(p.x, p.y + .15, p.z); const k = size * (.25 + .75 * ease(t)); m.scale.set(k, 1, k); m.material.opacity = 1 - t; });
  // a column of light, two crossed sheets so it has body from every side
  const beam = (p, delay = 0) => { for(const a of [0, Math.PI / 2]) light(wallGeo(), fadeTex, glowInk(), 850, delay, (m, t) => { m.position.set(p.x, p.y + 2.6, p.z); m.rotation.y = a + t * 1.2; m.scale.set(2.3, 5.6, 1); m.material.opacity = Math.sin(Math.PI * t) * (.8 + .2 * Math.sin(t * 60)); }); };
  // the trail of a warping ship, from a to b
  const trail = (a, b, ms, delay = 0) => light(flatGeo(), fadeTex, glowInk(), ms, delay, (m, t) => { const e = ease(clamp((t - .28) / .5, 0, 1)), tail = ease(clamp((t - .45) / .55, 0, 1)); const x0 = a.x + (b.x - a.x) * tail, z0 = a.z + (b.z - a.z) * tail, x1 = a.x + (b.x - a.x) * e, z1 = a.z + (b.z - a.z) * e; const L = Math.hypot(x1 - x0, z1 - z0); m.position.set((x0 + x1) / 2, Math.max(a.y, b.y) + 4.4, (z0 + z1) / 2); m.rotation.y = Math.atan2(x1 - x0, z1 - z0); m.scale.set(1.5, 1, Math.max(.01, L)); m.material.opacity = t > .28 ? .95 * (1 - Math.max(0, t - .8) * 5) : 0; });
  // the turn passes: a light runs over that player's side of the table
  function sweep(id){ const o = objs.get('mat:' + id); if(!o || !anim()) return; const it = o.it; light(flatGeo(), fadeTex, theme.trim || '#ffffff', 1000, 0, (m, t) => { const w = it.w * .28, x = (ease(t) - .5) * (it.w - w); m.position.set(it.x + x, .2, it.z); m.scale.set(w, 1, it.h); m.material.opacity = .35 * Math.sin(Math.PI * t); }); }
  const endLight = l => { scene.remove(l.m); l.m.material.dispose(); lights.delete(l); };

  // ------------ the opening: the camera comes down to the table and your hand is dealt from the deck
  let intro = null;
  function openTable(){
    const hand = [...objs.values()].filter(o => o.it.hand); for(const o of hand) o.g.visible = false;
    const to = { ...view }; Object.assign(view, limit({ x: 0, z: 0, d: to.d * 1.3, yaw: -.55, tilt: .62 })); placeCam(); intro = { t0: performance.now(), to, hand };
  }
  function startIntro(){
    const { to, hand } = intro; intro = null; goal = { from: { ...view }, to, t0: performance.now(), ms: 1300 };
    for(const o of hand) o.g.visible = true;
    hand.sort((a, b) => (a.it.hand ? a.it.hand.i : 0) - (b.it.hand ? b.it.hand.i : 0)).forEach((o, i) => { if(!o.it.hand) return; const p = pileAt(cfg.dealFrom); if(p) fromPile(o, p, 650 + i * 110); });
  }
  const waiting = () => [...pics.values()].some(p => p.wait);

  let pulsing = false;
  function step(now){
    let busy = false; pulsing = false; if(room && room.live && anim()) room.live(now); if(followStep(now)) busy = true;
    if(intro){ if(!waiting() || now - intro.t0 > 1800) startIntro(); busy = true; }
    for(const l of [...lights]){ const t = (now - l.t0) / l.ms; busy = true; if(t < 0) continue; if(t >= 1){ endLight(l); continue; } l.f(l.m, t); }
    for(const o of objs.values()){ if(o.wait){ busy = true; if(now >= o.wait) landed(o); } if(o.glow && o.it.pulse) pulsing = true; }
    if(pulsing) for(const [k, m] of glowMats) if(k.endsWith('|p')) m.opacity = .68 + .32 * Math.sin(now * .0052);
    if(goal){ const t = clamp((now - goal.t0) / goal.ms, 0, 1), e = ease(t); for(const k in goal.to) view[k] = goal.from[k] + (goal.to[k] - goal.from[k]) * e; placeCam(); if(t >= 1) goal = null; busy = true; }
    let shift = false;
    for(const o of [...objs.values(), ...leaving]){
      const inCam = o.it.hand || o.it.show || (drag && drag.on && drag.o === o);
      if(o.mv){
        const m = o.mv, t = clamp((now - m.t0) / m.ms, 0, 1), to = o.end || target(o);
        const e = m.warp ? ease(clamp((t - .28) / .5, 0, 1)) : ease(t);
        o.g.position.lerpVectors(m.from.p, to.p, e); o.g.quaternion.slerpQuaternions(m.from.q, to.q, e); o.g.scale.setScalar(m.from.s + (to.s - m.from.s) * e);
        if(m.warp) o.g.position.y += m.arc * ease(clamp(Math.min(t, 1 - t) / .25, 0, 1)); else if(m.hops) o.g.position.y += Math.abs(Math.sin(Math.PI * e * m.hops)) * m.arc; else if(m.bounce) o.g.position.y += Math.abs(Math.cos(Math.PI * 2.5 * t)) * (1 - t) * (1 - t) * 6; else if(m.arc) o.g.position.y += Math.sin(Math.PI * e) * m.arc;
        if(m.tilt){ const dx = to.p.x - m.from.p.x, dz = to.p.z - m.from.p.z, L = Math.hypot(dx, dz); if(L > 1) o.g.quaternion.premultiply(tmpQ.setFromAxisAngle(tmpV.set(dz / L, 0, -dx / L), Math.sin(Math.PI * t) * -.3)); } if(m.spin) o.g.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(.8, .3, .5).normalize(), (1 - e) * m.spin));
        if(t >= 1){ o.mv = null; if(leaving.delete(o)) drop(o); } busy = true; if(!inCam || m.arc) shift = true;
      } else if(inCam) put(o, target(o));
      const cs = !(inCam && !o.mv); if(o.cs !== cs){ o.cs = cs; o.body.traverse(x => { if(x.isMesh && x.userData.sh !== false) x.castShadow = cs && !NOSHADE.has(o.it.kind); }); shift = true; }
    }
    if(shift) R.shadowMap.needsUpdate = true;
    return busy;
  }
  const NOSHADE = new Set(['mat', 'text']);
  function frame(now){ if(dead) return; raf = requestAnimationFrame(frame); if(!dirty || !cv.width) return; dirty = false; const busy = step(now); R.render(scene, cam); if(busy){ if(ran && !calm){ slow = now - ran > 45 ? slow + 1 : Math.max(0, slow - 1); calm = slow > 12; } dirty = true; } ran = busy ? now : 0; if(busy) return; if(pulsing) setTimeout(redraw, 30); else if(alive()) setTimeout(redraw, 66); }
  // flames and stars move a few times a second, only while you look at the game and animations are on, and not on a computer that draws slowly (calm)
  let ran = 0, slow = 0, calm = false;
  const alive = () => !calm && room && room.live && anim() && !document.hidden && document.hasFocus();
  const wake = () => redraw(); window.addEventListener('focus', wake);

  function drop(o){ scene.remove(o.g); if(o.glow) o.glow = null; }
  function setGlow(o){
    const c = o.it.glow || (o.hover && !o.it.hand ? '#ffffff' : null); const sz = sizeOf(o.it) || [(o.it.r || 1) * 2, (o.it.r || 1) * 2];
    if(!c){ if(o.glow){ o.g.remove(o.glow); o.glow = null; redraw(); } return; }
    if(!o.glow){ o.glow = new T.Mesh(glowGeo(sz[0], sz[1]), glowMat(c, o.it.pulse)); o.glow.renderOrder = 3; o.g.add(o.glow); } else { o.glow.material = glowMat(c, o.it.pulse); o.glow.geometry = glowGeo(sz[0], sz[1]); }
    o.glow.position.y = (o.it.down ? -1 : 1) * (o.hh + .035); o.glow.rotation.z = o.it.down ? Math.PI : 0; redraw();
  }

  // ------------ a new state of the game
  let where = new Map(), turnNow = null; const TURNED = new T.Quaternion().setFromAxisAngle(Z, Math.PI);
  const SMALL = new Set(['token', 'cut', 'bar', 'crystal', 'cube']);
  const small = o => SMALL.has(o.it.kind) && !(o.it.tex || '').startsWith('art:count'), sort = o => o.it.kind + '|' + (o.it.tex || o.it.img || o.it.color || '');
  const topOf = (p, down) => { const t = target(p); t.p.y += p.hh + .1; if(down) t.q.multiply(TURNED); return t; };
  // a card leaves a pile: off its top, back up when the pile lies face down, so it turns over on the way
  function fromPile(o, p, delay){ const a = topOf(p, p.fd); if(p.it.hand) a.s = 1; go(o, a, MOVE + 80, delay, o.it.hand || o.it.show ? 4 : 3 + a.p.distanceTo(target(o).p) * .08, 0, { tilt: !o.it.hand && !o.it.show }); put(o, a); }
  // cards that fly onto a pile: the pile shows its new top only when the last of them has landed
  function toPile(o, p, from, delay){ const t = topOf(p, p.fd != null && p.it.n ? p.it.face === p.it.back : p.fd); o.end = t; o.hover = false; if(o.glow){ o.g.remove(o.glow); o.glow = null; } go(o, from, MOVE, delay, 3 + from.p.distanceTo(t.p) * .08, 0, { tilt: true }); leaving.add(o); p.lands = Math.max(p.lands || 0, performance.now() + delay + MOVE); }
  function landed(o){ o.wait = 0; build(o); setGlow(o); settle(o); shadows(); }
  function update({ items, zones, theme: th, turn, focus }){
    tick++; if(th) setTheme(th); for(const o of objs.values()) if(o.wait) landed(o);
    const move = !first && anim(); const seen = new Set(); const nz = zones || new Map(); let k = 0, k2 = 0; const fresh = [], grew = [];
    for(const it of items){
      seen.add(it.id); let o = objs.get(it.id);
      if(!o){ o = { id: it.id, it, g: new T.Group(), body: new T.Group(), hh: 0, look: null }; o.g.add(o.body); scene.add(o.g); objs.set(it.id, o); build(o); setGlow(o); fresh.push(o); continue; }
      const was = o.it, from = poseNow(o); o.it = it; const l = lookOf(it), changed = o.look !== l; touch(o);
      if(move && changed && it.kind === 'deck' && it.n > was.n){ o.lands = 0; grew.push(o); continue; }
      if(changed) build(o);
      setGlow(o);
      const turned = (was.ry || 0) !== (it.ry || 0) || !!was.down !== !!it.down;
      const same = !o.mv && was.x === it.x && was.z === it.z && (was.y || 0) === (it.y || 0) && !turned && !was.hand === !it.hand && !was.show === !it.show && (!it.show || was.show.x === it.show.x && was.show.size === it.show.size) && was.v === it.v && was.roll === it.roll && was.s === it.s && (!it.hand || was.hand.i === it.hand.i && was.hand.n === it.hand.n) && was.n === it.n;
      if(same || o === (drag && drag.on && drag.o)) {
        if(!o.mv && !it.hand && !it.show) put(o, target(o));
        // a number that changed jumps
        if(move && changed && !o.mv && (it.kind === 'text' && was.text !== it.text || it.kind === 'token' && was.tex !== it.tex)){ const a = target(o); a.s *= it.kind === 'text' ? 1.7 : 1.4; go(o, a, 420); }
        continue;
      }
      if(!move){ settle(o); continue; }
      const to = target(o), far = from.p.distanceTo(to.p), card = it.kind === 'card';
      if(it.kind === 'die' && was.roll !== it.roll){ go(o, from, 950, 0, 0, 11, { bounce: true }); continue; }
      if(it.fx === 'warp' && far > 3){ warp(o, from, to.p); continue; }
      if(it.kind === 'cube' && far > .3){ go(o, from, 260 + Math.min(6, Math.round(far / 1.1)) * 130, 0, .9, 0, { hops: clamp(Math.round(far / 1.1), 1, 6) }); continue; }
      if(far < .3) go(o, from, turned ? 460 : 160, 0, turned ? (card ? 2.4 : 1.4) : null);
      else go(o, from, it.hand && was.hand ? 280 : MOVE, card && !(it.hand && was.hand) ? Math.min(6, k++) * 55 : 0, it.hand ? null : card || it.kind === 'stand' ? 2 + far * .09 : small(o) ? 1 + far * .06 : null, 0, { tilt: card && !it.hand && !it.show });
    }
    const gone = [...objs].filter(([id]) => !seen.has(id)).map(([id, o]) => { objs.delete(id); if(hov === o) hov = null; return o; });
    // pieces that leave one place and turn up in another are the same piece: resources paid, tokens taken, Away Teams sent
    const pairs = new Map(); if(move) for(const o of gone) if(small(o)){ const q = sort(o); (pairs.get(q) || pairs.set(q, []).get(q)).push(o); }
    const bank = () => ({ p: new T.Vector3(cfg.bank ? cfg.bank[0] : 0, 3, cfg.bank ? cfg.bank[1] : 0), q: new T.Quaternion(), s: .35 });
    // things that were not on the table: a card starts from the pile it was in, a piece from where it was or from the bank
    for(const o of fresh){
      const it = o.it; if(!move){ settle(o); continue; }
      const z = it.uid != null ? where.get(String(it.uid)) : null; const p = z && pileAt(z);
      if(p && p !== o){ fromPile(o, p, Math.min(8, k++) * 75); continue; }
      const src = it.from && (objs.get(it.from) || gone.find(q => q.id === it.from));
      if(it.fx === 'warp' && (!src || poseNow(src).p.distanceTo(target(o).p) > 6)){ const a = src ? poseNow(src) : target(o); a.s = 1; a.q = target(o).q; a.p.y += src ? .2 : 6; warp(o, a, target(o).p); put(o, a); }
      else if(it.kind === 'die'){ const a = target(o); a.p.add(new T.Vector3(14, 0, 5)); go(o, a, 950, 0, 0, 14, { bounce: true }); put(o, a); }
      else if(it.flip){ const a = target(o); a.q.multiply(TURNED); go(o, a, 560, 0, 2.2); put(o, a); }
      else if(small(o)){
        const q = pairs.get(sort(o)), old = q && q.shift(); const d = Math.min(14, k2++) * 45;
        if(it.fx === 'beam'){ if(old) old.beamed = true; const a = target(o); a.s = .001; go(o, a, 420, d + 330); put(o, a); beam(target(o).p, d); if(old){ beam(old.g.position, d); fade(old, d + 250); } }
        else { const a = old ? poseNow(old) : bank(); if(old){ old.paired = true; } go(o, a, 480 + a.p.distanceTo(target(o).p) * 5, d, 2 + a.p.distanceTo(target(o).p) * .09); put(o, a); }
      }
      else if(it.kind === 'mat' || it.kind === 'text' || it.kind === 'deck' || it.kind === 'board') settle(o);
      else { const a = target(o); a.p.y += 5; a.s *= .6; go(o, a, 380, Math.min(8, k++) * 40); put(o, a); }
    }
    for(const o of gone){
      if(o.beamed) continue; const it = o.it; const z = it.uid != null ? nz.get(String(it.uid)) : null; const p = z && pileAt(z);
      if(!move || o.paired || !(it.kind === 'card' || small(o) || it.kind === 'stand')){ drop(o); continue; }
      const a = poseNow(o);
      if(p) toPile(o, p, a, Math.min(6, k++) * 55);
      else if(it.fx === 'beam'){ beam(a.p); fade(o, 250); }
      else if(it.fx === 'warp'){ ring(a.p); fade(o); }
      else if(small(o)){ o.end = bank(); go(o, a, 520, Math.min(10, k2++) * 35, 3); leaving.add(o); }
      else fade(o);
    }
    // cards that went from one pile to another without being seen (a reshuffle, cards milled): a few fly across
    if(move && where.size){
      const flows = new Map(); for(const [u, z] of nz){ const w = where.get(u); if(w && w !== z && !seen.has('c:' + u) && !gone.some(o => String(o.it.uid) === u)){ const q = w + '>' + z; flows.set(q, (flows.get(q) || 0) + 1); } }
      for(const [q, n] of flows){ const [w, z] = q.split('>'), a = pileAt(w), b = pileAt(z); if(!a || !b || a === b || !(b.it.face || a.it.face)) continue; const up = b.it.face && b.it.face !== b.it.back;
        const many = Math.min(9, n); for(let i = 0; i < many; i++){ const it = { id: 'fly', kind: 'card', face: up ? b.it.face : a.shown || b.it.back, back: b.it.back || a.it.back }; if(!it.face) continue; if(!it.back) it.back = it.face; const o = { id: 'fly', it, g: new T.Group(), body: new T.Group(), hh: 0, look: null }; o.g.add(o.body); scene.add(o.g); build(o); const f = topOf(a, a.fd); f.p.y += i * CARD_T; put(o, f); toPile(o, b, f, i * 70); } }
    }
    for(const o of grew){ if(o.lands) o.wait = o.lands - 60; else { build(o); setGlow(o); go(o, poseNow(o), 160); } }
    for(const o of objs.values()) if(o.it.kind === 'deck') o.shown = o.it.face;
    if(turn !== turnNow){ if(move && turn) sweep(turn); turnNow = turn; }
    where = nz; free(); shadows(); if(first && anim()) openTable(); first = false; follow(focus);
  }
  // a ship goes to warp: it lifts, dashes along a trail of light and drops out where it arrives
  function warp(o, from, to){ const ms = 1150; go(o, from, ms, 0, 2.6, 0, { warp: true }); trail(from.p.clone(), to.clone(), ms); ring(to.clone(), ms * .78); }
  const fade = (o, delay = 0) => { const a = poseNow(o); o.hover = false; if(o.glow){ o.g.remove(o.glow); o.glow = null; } o.end = { p: a.p.clone().setY(a.p.y + (o.it.fx === 'beam' ? .3 : 4)), q: a.q, s: .01 }; go(o, a, 340, delay); leaving.add(o); };
  // keep what a thing uses from being freed
  function touch(o){ const it = o.it; for(const k of [it.face, it.back, it.img, it.tex]) if(k){ const p = pics.get(k); if(p) p.used = tick; } if(o.pic) o.pic.used = tick; }
  function free(){
    if(pics.size < 170) return;
    for(const [k, p] of pics) if(p.used < tick - 25 && !k.startsWith('art:') && (p.img || p.text)){ for(const pre of ['n|', 'd|']){ const m = mats.get(pre + k); if(m){ m.dispose(); mats.delete(pre + k); } } p.tex.dispose(); pics.delete(k); }
  }

  // ------------ mouse: hover, click, drag from the hand, move the camera
  const ptr = { nx: 0, ny: 0, x: 0, y: 0 }; let drag = null, pan = null, hov = null; const ray = new T.Raycaster(), ground = new T.Plane(Y, 0);
  const at = e => { const r = cv.getBoundingClientRect(); ptr.x = e.clientX; ptr.y = e.clientY; ptr.nx = (e.clientX - r.left) / r.width * 2 - 1; ptr.ny = 1 - (e.clientY - r.top) / r.height * 2; };
  const groundAt = () => { ray.setFromCamera(new T.Vector2(ptr.nx, ptr.ny), cam); return ray.ray.intersectPlane(ground, new T.Vector3()); };
  function pick(){
    // the hand first, by where its cards rest (not where a raised card is), so moving along the hand goes card by card
    const px = ptr.nx * halfH * cam.aspect, py = ptr.ny * halfH; let hit = null;
    for(const o of objs.values()) if(o.it.hand && o.it.hit !== false){ const h = handSpot(o.it.hand.i, o.it.hand.n); const c = Math.cos(-h.roll), s = Math.sin(-h.roll), dx = px - h.x, dy = py - h.y; const lx = dx * c - dy * s, ly = dx * s + dy * c; if(Math.abs(lx) < h.w / 2 && ly < h.h / 2 && (!hit || o.it.hand.i > hit.it.hand.i)) hit = o; }
    if(!hit && hov && hov.it.hand){ const h = handSpot(hov.it.hand.i, hov.it.hand.n, true); if(Math.abs(px - h.x) < CW * h.s / 2 && py < h.y + CH * h.s / 2) hit = hov; }
    if(hit) return hit;
    ray.setFromCamera(new T.Vector2(ptr.nx, ptr.ny), cam);
    const list = []; for(const o of objs.values()) if(o.it.hit && !o.it.hand) list.push(o.body); const r = ray.intersectObjects(list, true)[0]; return r ? r.object.userData.o : null;
  }
  function setHover(o){
    if(hov === o) return; const old = hov; hov = o;
    for(const x of [old, o]) if(x && (objs.get(x.id) === x)){ const from = poseNow(x); x.hover = x === o; setGlow(x); if(!x.it.still || x.it.hand) go(x, from, anim() ? 130 : 1); }
    cv.style.cursor = o ? (o.it.drag ? 'grab' : 'pointer') : ''; if(cfg.onHover) cfg.onHover(o ? o.it : null, ptr.x, ptr.y, () => o && objs.get(o.id) === o ? boxOf(o) : null);
  }
  // the part of the window a thing covers (a hand card: when it is raised)
  function boxOf(o){
    const r = cv.getBoundingClientRect(), it = o.it, sx = x => r.left + (x + 1) / 2 * r.width, sy = y => r.top + (1 - y) / 2 * r.height;
    if(it.hand){ const h = handSpot(it.hand.i, it.hand.n, true), a = CW * h.s / 2, b = CH * h.s / 2, hw = halfH * cam.aspect; return { left: sx((h.x - a) / hw), right: sx((h.x + a) / hw), top: sy((h.y + b) / halfH), bottom: sy((h.y - b) / halfH) }; }
    const b = new T.Box3().setFromObject(o.body), xs = [], ys = []; if(b.isEmpty()) return null;
    for(const x of [b.min.x, b.max.x]) for(const y of [b.min.y, b.max.y]) for(const z of [b.min.z, b.max.z]){ const p = new T.Vector3(x, y, z).project(cam); xs.push(sx(p.x)); ys.push(sy(p.y)); }
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  }
  function down(e){
    at(e); const o = e.pointerType === 'mouse' ? hov : pick(); try { cv.setPointerCapture(e.pointerId); } catch(x){}
    if(e.button === 0 && o && o.it.drag) drag = { o, x: e.clientX, y: e.clientY, on: false };
    else { pan = { x: e.clientX, y: e.clientY, o: e.button === 0 ? o : null, turn: e.button === 2 || e.button === 1 || e.ctrlKey, on: false, v: { ...view }, g: groundAt() }; if(e.button === 1) e.preventDefault(); }
  }
  function move(e){
    at(e);
    if(drag){ if(!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8){ drag.on = true; const o = drag.o; go(o, poseNow(o), 120); if(cfg.onHover) cfg.onHover(null); cv.style.cursor = 'grabbing'; }
      if(drag.on){ redraw(); if(cfg.onDrag) cfg.onDrag(true, overTable()); } return; }
    if(pan){ const dx = e.clientX - pan.x, dy = e.clientY - pan.y; if(!pan.on && Math.hypot(dx, dy) < 6) return;
      if(!pan.on){ pan.on = true; setHover(null); goal = null; letGo(); } moved = true; if(cfg.onView) cfg.onView(null);
      if(pan.turn){ view.yaw = pan.v.yaw - dx * .005; view.tilt = pan.v.tilt + dy * .004; limit(view); placeCam(); }
      else if(pan.g){ cv.style.cursor = 'grabbing'; Object.assign(view, pan.v); placeCam(); const g = groundAt(); if(g){ view.x = pan.v.x + pan.g.x - g.x; view.z = pan.v.z + pan.g.z - g.z; limit(view); placeCam(); } }
      return; }
    if(e.pointerType === 'mouse') setHover(pick());
  }
  const overTable = () => ptr.ny > -1 + 2 * (cfg.handSize || .235) + .12;
  function up(e){
    at(e); const d = drag, p = pan; drag = pan = null; cv.style.cursor = '';
    if(d){ if(d.on){ if(cfg.onDrag) cfg.onDrag(false); const o = d.o; o.hover = false; if(hov === o) hov = null; setGlow(o); if(e.type === 'pointerup' && overTable() && cfg.onDrop) cfg.onDrop(o.it); if(objs.get(o.id) === o && !o.mv) go(o, poseNow(o), 260); } else if(e.type === 'pointerup') click(d.o); }
    else if(p && !p.on && p.o && e.type === 'pointerup') click(p.o);
  }
  const click = o => { if(cfg.onClick) cfg.onClick(o.it); };
  function wheel(e){
    e.preventDefault(); at(e); setHover(null); goal = null; letGo(); const g = groundAt(); const f = Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 30 : 1), -240, 240) * .0011), old = view.d; view.d *= f; limit(view);
    if(g){ const k = 1 - view.d / old; view.x += (g.x - view.x) * k; view.z += (g.z - view.z) * k; limit(view); } moved = true; placeCam(); if(cfg.onView) cfg.onView(null);
  }
  const leave = () => { if(!drag && !pan) setHover(null); };
  const noMenu = e => e.preventDefault();
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', leave); cv.addEventListener('wheel', wheel, { passive: false }); cv.addEventListener('contextmenu', noMenu);
  const lost = e => { e.preventDefault(); if(!dead && cfg.onLost) cfg.onLost(); }; cv.addEventListener('webglcontextlost', lost);

  function size(){ const w = host.clientWidth, h = host.clientHeight; if(!w || !h) return; R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); R.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); if(intro) intro.to = fit(cfg.views[viewName]); else if(goal && !moved) goal.to = fit(cfg.views[viewName]); else if(!moved) look(viewName, true); else placeCam(); redraw(); }
  // painted art that finished drawing later (icons) and fonts that arrived later: print it again
  const reprint = () => { for(const [k, p] of pics) if(k.startsWith('art:')) p.tex.needsUpdate = true; redraw(); };
  if(cfg.onArt) cfg.onArt(reprint);
  if(document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { if(dead) return; for(const [k, p] of [...pics]) if(p.text){ p.tex.dispose(); pics.delete(k); } for(const o of objs.values()) if(o.it.kind === 'text') build(o); redraw(); });
  const ro = new ResizeObserver(size); ro.observe(host); size(); look('table', true); raf = requestAnimationFrame(frame);

  return {
    update, look: (...a) => { setHover(null); letGo(); look(...a); }, setHover: () => setHover(null),
    // for the browser tests: where a thing is on the screen, and what is on the table
    spot(id){ const o = objs.get(id); if(!o) return null; const r = cv.getBoundingClientRect(); if(o.it.hand){ const h = handSpot(o.it.hand.i, o.it.hand.n); const c = o.it.hand.i === o.it.hand.n - 1 ? 0 : -h.w * .4; return { x: r.left + ((h.x + c) / (halfH * cam.aspect) + 1) / 2 * r.width, y: r.top + (1 - h.y / halfH) / 2 * r.height }; } const p = o.g.position.clone().project(cam); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height }; },
    ids: () => [...objs.keys()], item: id => objs.get(id)?.it, view: () => ({ ...view }), busy: () => !!goal || !!glide || !!homeAt || !!intro || lights.size > 0 || [...objs.values()].some(o => o.wait) || leaving.size > 0 || [...objs.values()].some(o => o.mv), info: () => ({ ...R.info.render, tex: R.info.memory.textures, geo: R.info.memory.geometries }),
    loading: () => [...pics.values()].filter(p => p.wait).length,
    dispose(){
      dead = true; window.removeEventListener('focus', wake); if(cfg.offArt) cfg.offArt(reprint); cancelAnimationFrame(raf); ro.disconnect(); clearFurniture();
      for(const p of pics.values()) p.tex.dispose(); for(const m of [...mats.values(), ...edgeMats.values(), ...glowMats.values()]) m.dispose(); for(const g of geos.values()) g.dispose(); for(const l of [...lights]) endLight(l); for(const t of [paperTex, glowTex, feltTex, fadeTex, ringTex]) if(t) t.dispose();
      envRT.dispose(); R.dispose(); R.forceContextLoss(); cv.remove();
    },
  };
}
