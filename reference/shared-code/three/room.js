// What stands around the 3D table: a room for each theme (theme.room). Everything here is scenery: it cannot be clicked, and it
// never lights or covers the cards. Shared by every game app: it knows no game. Fix it here too when you fix it in an app.
import * as T from 'three';

const FLOOR = -62;                      // the table stands 62 cm high
const GOLD = '#c79a45';
// w, d: size of the table top; aniso: texture sharpness; rim: colour of its legs. Returns { g, live(now) } or null for a theme without a room
export function makeRoom(kind, { w, d, aniso, small, rim }){
  const make = ROOMS[kind]; if(!make) return null;
  const g = new T.Group(), lives = [], hw = w / 2, hd = d / 2; let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .8, envMapIntensity: .35, ...o });
  const add = (geo, mat, x = 0, y = 0, z = 0, to = g) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); return m; };
  const paint = (cw, ch, f) => { const c = document.createElement('canvas'); c.width = small ? cw / 2 : cw; c.height = small ? ch / 2 : ch; const x = c.getContext('2d'); if(small) x.scale(.5, .5); f(x, cw, ch); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso; return t; };
  const blob = (x, cx, cy, r, stops, sy = 1) => { x.save(); x.translate(cx, cy); x.scale(1, sy); const q = x.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([a, c]) => q.addColorStop(a, c)); x.fillStyle = q; x.fillRect(-r, -r, 2 * r, 2 * r); x.restore(); };
  const glowTex = paint(128, 128, (x, a) => blob(x, a / 2, a / 2, a / 2, [[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]));
  const own = [glowTex];
  const glow = (x, y, z, size, color, o = .6, to = g) => { const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: o, depthWrite: false, blending: T.AdditiveBlending, fog: false })); s.position.set(x, y, z); s.scale.setScalar(size); to.add(s); return s; };
  // the floor: one painted picture, S cm wide, with the table's own shadow on it
  const floor = (S, rough, f) => add(new T.PlaneGeometry(S, S).rotateX(-Math.PI / 2), std('#fff', { roughness: rough, map: paint(2048, 2048, (x, n) => { const u = n / S; f(x, n, u); x.save(); x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = 26 * u; x.shadowOffsetX = 4 * n; x.fillStyle = '#000'; for(let i = 0; i < 2; i++) x.fillRect(n / 2 - hw * u * .96 - 4 * n, n / 2 - hd * u * .96, w * u * .92, d * u * .92); x.restore(); }) }), 0, FLOOR, 0);
  const walls = (S, H, map, o = {}) => { const m = std('#fff', { map, side: T.BackSide, roughness: 1, ...o }); add(new T.CylinderGeometry(S, S, H, 48, 1, true), m, 0, FLOOR + H / 2, 0); return m; };
  const box = (a, b, c, mat, x, y, z, ry = 0, to = g) => { const m = add(new T.BoxGeometry(a, b, c), mat, x, y, z, to); m.rotation.y = ry; return m; };
  const cyl = (r1, r2, h, mat, x, y, z, n = 20, to = g) => add(new T.CylinderGeometry(r1, r2, h, n), mat, x, y, z, to);

  // a flame with its glow; k flames share one lamp
  const flameGeo = new T.SphereGeometry(1, 20, 16); { const p = flameGeo.attributes.position; for(let i = 0; i < p.count; i++){ const y = p.getY(i); const k = y > 0 ? 1 - y * .82 : 1; p.setXYZ(i, p.getX(i) * k, y > 0 ? y * 2.3 : y, p.getZ(i) * k); } }
  const flame = (x, y, z, s, to = g) => { const ph = rnd() * 9, m = add(flameGeo, new T.MeshBasicMaterial({ color: '#ffd27a', fog: false }), x, y, z, to), h = glow(x, y + s, z, s * 17, '#ff9a3c', .5, to); m.scale.setScalar(s);
    lives.push(t => { const f = Math.sin(t * 9 + ph) * .5 + Math.sin(t * 23 + ph * 2) * .3; m.scale.set(s * (1 - f * .07), s * (1 + f * .14), s * (1 - f * .07)); m.position.x = x + Math.sin(t * 5 + ph) * s * .08; h.material.opacity = .5 + f * .07; }); };
  const lamp = (x, y, z, color, power, dist) => { const l = new T.PointLight(color, power, dist, 1.1); l.position.set(x, y, z); g.add(l); const ph = rnd() * 9; lives.push(t => { l.intensity = power * (1 + Math.sin(t * 7 + ph) * .05 + Math.sin(t * 17 + ph) * .04); }); };
  const candle = (x, y, z, r, h, to = g) => { cyl(r, r * 1.04, h, std('#efe2c2', { roughness: .6, emissive: '#7a4a14', emissiveIntensity: .5 }), x, y + h / 2, z, 16, to); cyl(.08, .08, .5, std('#1a120a'), x, y + h + .2, z, 6, to); flame(x, y + h + 1, z, .55, to); };
  // a standing candle holder of iron: a pole on a foot, five candles on its arms
  const candelabra = (x, z, metal) => { const m = std(metal, { metalness: .7, roughness: .45 }); cyl(9, 10, 2, m, x, FLOOR + 1, z, 24); cyl(1, 1.3, 58, m, x, FLOOR + 30, z, 12); add(new T.TorusGeometry(8.4, .55, 8, 36).rotateX(Math.PI / 2), m, x, -4, z); box(16.8, .8, .8, m, x, -4, z); box(.8, .8, 16.8, m, x, -4, z);
    for(const [a, b, h] of [[8.4, 0, 7], [-8.4, 0, 6], [0, 8.4, 6.6], [0, -8.4, 7.6], [0, 0, 9.5]]){ cyl(1.9, 1.1, 1.1, m, x + a, -3.2, z + b, 14); candle(x + a, -2.8, z + b, 1.15, h); } lamp(x, 14, z, '#ffa552', 520, 150); };
  const barrel = (x, z, r = 13, h = 34) => { const pts = []; for(let i = 0; i <= 10; i++){ const t = i / 10; pts.push(new T.Vector2(r * (.82 + .18 * Math.sin(Math.PI * t)), t * h)); } pts.push(new T.Vector2(r * .74, h), new T.Vector2(r * .74, h - 1.4), new T.Vector2(0, h - 1.4)); add(new T.LatheGeometry(pts, 26), std('#6b4322', { side: T.DoubleSide, roughness: .85 }), x, FLOOR, z); const iron = std('#3a3532', { metalness: .7, roughness: .5 }); for(const t of [.13, .36, .64, .87]) add(new T.TorusGeometry(r * (.825 + .18 * Math.sin(Math.PI * t)), .55, 6, 30).rotateX(Math.PI / 2), iron, x, FLOOR + t * h, z); };
  const crate = (x, z, s, ry) => { const c = new T.Group(); c.position.set(x, FLOOR + s / 2, z); c.rotation.y = ry; g.add(c); const a = std('#7a5530'), b = std('#5c3d20'); box(s, s, s, a, 0, 0, 0, 0, c); for(const i of [-1, 1]) for(const j of [-1, 1]){ box(s + 1.4, 3, 3, b, 0, i * (s / 2 - 1), j * (s / 2 - 1), 0, c); box(3, 3, s + 1.4, b, i * (s / 2 - 1), j * (s / 2 - 1), 0, 0, c); box(3, s + 1.4, 3, b, i * (s / 2 - 1), 0, j * (s / 2 - 1), 0, c); } };
  // a clipped little tree in a pot
  const plant = (x, z, pot, h = 34) => { cyl(10, 7.5, 18, std(pot, { roughness: .7 }), x, FLOOR + 9, z, 32); cyl(9.2, 9.2, .6, std('#2d2118'), x, FLOOR + 17.4, z, 26); cyl(.9, 1.3, h, std('#5a4630'), x, FLOOR + 17 + h / 2, z, 10);
    const n = 420, leaves = new T.InstancedMesh(new T.SphereGeometry(1, 7, 5).scale(1.15, .2, 2.7).translate(0, 0, 1.6), std('#ffffff', { roughness: .65 }), n), o = new T.Object3D(), c = new T.Color(), up = new T.Vector3();
    for(let i = 0; i < n; i++){ const a = rnd() * 6.283, y = rnd() * 2 - 1, k = Math.sqrt(1 - y * y), R = 12.5 * (.72 + rnd() * .3); up.set(Math.cos(a) * k, y, Math.sin(a) * k); o.position.set(x + up.x * R, FLOOR + 18 + h + up.y * R * 1.12, z + up.z * R); o.lookAt(o.position.x + up.x + rnd() - .5, o.position.y + up.y + rnd() * .9 - .2, o.position.z + up.z + rnd() - .5); o.updateMatrix(); leaves.setMatrixAt(i, o.matrix); leaves.setColorAt(i, c.setHSL(.27 + rnd() * .05, .34, .2 + rnd() * .15)); } g.add(leaves); };
  // a desk with a glowing sloped screen, facing the table
  const console_ = (x, z, ry, len, body, map) => { const c = new T.Group(); c.position.set(x, FLOOR, z); c.rotation.y = ry; g.add(c); box(len, 34, 20, body, 0, 17, 0, 0, c); const s = box(len, 2, 24, body, 0, 38, 1, 0, c); s.rotation.x = .42; const p = add(new T.PlaneGeometry(len - 3, 21).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map, toneMapped: false }), 0, 39.2, 1.5, c); p.rotation.x = .42; return p; };
  const stars = (n, R, size, color = '#ffffff') => { const p = []; for(let i = 0; i < n; i++){ const a = rnd() * Math.PI * 2, y = rnd(); p.push(Math.cos(a) * R * Math.sqrt(1 - y * y), FLOOR + y * R, Math.sin(a) * R * Math.sqrt(1 - y * y)); } const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(p, 3)); const s = new T.Points(q, new T.PointsMaterial({ color, size, sizeAttenuation: false, transparent: true, opacity: .85, fog: false })); g.add(s); return s; };

  // the legs of the table
  for(const a of [-1, 1]) for(const b of [-1, 1]) cyl(3.4, 2.4, -FLOOR - 4, std(rim, { roughness: .5 }), a * (hw - 11), (FLOOR - 4) / 2, b * (hd - 11), 20);

  make({ g, w, d, hw, hd, rnd, std, add, paint, blob, glow, floor, walls, box, cyl, candle, candelabra, lamp, flame, barrel, crate, plant, console_, stars, lives });
  return { g, live: lives.length ? now => { const t = now / 1000; for(const f of lives) f(t); } : null,
    dispose(){ const seen = new Set(); g.traverse(o => { if(o.geometry) o.geometry.dispose(); for(const m of [].concat(o.material || [])){ if(m.map) seen.add(m.map); m.dispose(); } }); for(const t of [...seen, ...own]) t.dispose(); } };
}

// ------------ painted pictures used by more than one room
const planks = (x, n, rnd, base, rows) => { x.fillStyle = base; x.fillRect(0, 0, n, n); const h = n / rows; for(let r = 0; r < rows; r++) for(let a = -rnd() * 500; a < n;){ const l = 420 + rnd() * 380; x.fillStyle = `rgba(${rnd() > .5 ? '0,0,0' : '255,190,120'},${rnd() * .16})`; x.fillRect(a, r * h, l, h); for(let k = 0; k < 9; k++){ x.strokeStyle = `rgba(20,8,0,${.06 + rnd() * .16})`; x.lineWidth = 1 + rnd() * 1.6; const y = r * h + rnd() * h; x.beginPath(); x.moveTo(a, y); x.bezierCurveTo(a + l * .3, y + rnd() * 8 - 4, a + l * .6, y + rnd() * 8 - 4, a + l, y); x.stroke(); } x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(a, r * h, 2.5, h); x.fillRect(a, r * h, l, 2.5); a += l; } };
// a woven carpet with a meander border
const carpet = (x, W, H, col, line, dark) => { x.fillStyle = col; x.fillRect(0, 0, W, H); for(let i = 0; i < H; i += 4){ x.fillStyle = i % 8 ? 'rgba(0,0,0,.08)' : 'rgba(255,220,180,.05)'; x.fillRect(0, i, W, 2); }
  const frame = (o, t, c) => { x.strokeStyle = c; x.lineWidth = t; x.strokeRect(o, o, W - 2 * o, H - 2 * o); }; frame(16, 32, dark); frame(40, 7, line); frame(152, 7, line); frame(96, 92, dark); x.strokeStyle = line; x.lineWidth = 7;
  const s = 76, run = (len, put) => { const n = Math.floor((len - 330) / s), a0 = (len - n * s) / 2; for(let i = 0; i < n; i++) put(a0 + i * s); };
  const key = (ox, oy, r) => { x.save(); x.translate(ox, oy); x.rotate(r); x.beginPath(); x.moveTo(0, 26); x.lineTo(0, -26); x.lineTo(56, -26); x.lineTo(56, 10); x.lineTo(24, 10); x.lineTo(24, -6); x.moveTo(0, 26); x.lineTo(s, 26); x.stroke(); x.restore(); };
  run(W, a => { key(a, 96, 0); key(W - a, H - 96, Math.PI); }); run(H, a => { key(W - 96, a, Math.PI / 2); key(96, H - a, -Math.PI / 2); }); };
// a control panel: coloured blocks, bars and numbers on black
const panel = (x, W, H, cols, rnd) => { x.fillStyle = '#04060a'; x.fillRect(0, 0, W, H); const col = () => cols[Math.floor(rnd() * cols.length)];
  x.fillStyle = cols[0]; x.beginPath(); x.roundRect(14, 14, 150, H - 28, [60, 0, 0, 60]); x.fill(); x.fillRect(120, 14, W * .36, 26); x.fillRect(120, H - 40, W * .5, 26); x.fillStyle = '#04060a'; x.beginPath(); x.roundRect(96, 40, W, H - 80, [36, 0, 0, 36]); x.fill();
  x.fillStyle = cols[1]; x.fillRect(120 + W * .37, 14, W * .3, 26); x.fillStyle = cols[2 % cols.length]; x.fillRect(120 + W * .68, 14, W - 140 - W * .68, 26);
  for(let a = 130; a < W - 150; a += 172) if(rnd() > .3) for(let b = 0; b < 4; b++){ x.fillStyle = col(); x.beginPath(); x.roundRect(a, 64 + b * (H - 128) / 4, 60 + rnd() * 90, (H - 128) / 4 - 9, 12); x.fill(); } else { x.strokeStyle = col(); x.lineWidth = 4; x.beginPath(); for(let q = 0; q <= 150; q += 6) x.lineTo(a + q, H / 2 + Math.sin(q * .09 + a) * (H * .2) * Math.sin(q / 150 * Math.PI)); x.stroke(); } };
const nightSky = (x, W, H, rnd) => { x.fillStyle = '#02040b'; x.fillRect(0, 0, W, H); for(let i = 0; i < 900; i++){ x.fillStyle = `rgba(${rnd() > .7 ? '170,200,255' : '255,255,255'},${.2 + rnd() * .8})`; const r = rnd() < .94 ? 1.1 : 2.3; x.beginPath(); x.arc(rnd() * W, rnd() * H, r, 0, 7); x.fill(); } };

const ROOMS = {
  // Imperium, Tabletop: an old study by candlelight
  study({ g, w, d, hw, hd, rnd, paint, blob, floor, walls, add, std, candelabra, barrel, crate, box, candle, cyl }){
    floor(520, .75, (x, n) => { planks(x, n, rnd, '#4a2c17', 30); blob(x, n / 2, n / 2, n * .72, [[0, 'rgba(255,160,70,.2)'], [.4, 'rgba(60,25,5,.1)'], [1, 'rgba(8,4,2,.92)']]); });
    add(new T.PlaneGeometry(w + 88, d + 74).rotateX(-Math.PI / 2), std('#fff', { roughness: 1, map: paint(2048, 1696, (x, a, b) => { carpet(x, a, b, '#6d1f1c', '#d3a552', '#3d100f'); blob(x, a / 2, b / 2, a * .62, [[0, 'rgba(0,0,0,.65)'], [.68, 'rgba(0,0,0,.4)'], [1, 'rgba(0,0,0,0)']], b / a); }) }), 0, FLOOR + .4, 4);
    for(const s of [-1, 1]) candelabra(s * (hw + 17), -14, '#4b4038');
    barrel(hw + 27, 38); barrel(hw + 46, 14, 11, 30); crate(-hw - 28, 40, 26, .3); crate(-hw - 50, 12, 20, -.2);
    // on the table: three candles on a brass plate, beside the market
    const px = -hw + 9, pz = -7; cyl(5.4, 4.6, .5, std(GOLD, { metalness: .85, roughness: .35, envMapIntensity: .9 }), px, .25, pz, 40); candle(px - 1.8, .5, pz + 1, 1.25, 4.6); candle(px + 2.1, .5, pz + 1.2, 1.15, 3.1); candle(px + .4, .5, pz - 2.1, 1.3, 6);
    // walls full of books, with tall windows
    walls(236, 230, paint(4096, 1024, (x, W, H) => { x.fillStyle = '#2c190d'; x.fillRect(0, 0, W, H); const bay = W / 16;
      for(let i = 0; i < 16; i++){ const a = i * bay; if(i % 4 === 2){ x.fillStyle = '#17233f'; x.beginPath(); x.roundRect(a + 40, 130, bay - 80, H - 330, [90, 90, 0, 0]); x.fill(); for(let k = 0; k < 26; k++){ x.fillStyle = `rgba(255,255,255,${rnd()})`; x.fillRect(a + 46 + rnd() * (bay - 92), 170 + rnd() * (H - 420), 2, 2); } x.strokeStyle = '#1a0e06'; x.lineWidth = 9; x.strokeRect(a + bay / 2, 130, 0, H - 330); for(let y = 260; y < H - 200; y += 130) x.strokeRect(a + 40, y, bay - 80, 0); continue; }
        x.fillStyle = '#1a0d06'; x.fillRect(a + 12, 60, bay - 24, H - 60); for(let s = 0; s < 7; s++){ const y = 80 + s * 130; for(let b = a + 20; b < a + bay - 30;){ const bw = 8 + rnd() * 15, bh = 70 + rnd() * 36; x.fillStyle = ['#6b2a20', '#2d4a3a', '#7a5a2a', '#27375c', '#4a2440', '#8a7350'][Math.floor(rnd() * 6)]; x.fillRect(b, y + 112 - bh, bw, bh); x.fillStyle = 'rgba(230,190,110,.5)'; x.fillRect(b, y + 122 - bh, bw, 3); b += bw + 1.5; } x.fillStyle = '#4a2c16'; x.fillRect(a + 8, y + 112, bay - 16, 14); } }
      const q = x.createLinearGradient(0, 0, 0, H); q.addColorStop(0, 'rgba(0,0,0,.85)'); q.addColorStop(.6, 'rgba(10,4,0,.35)'); q.addColorStop(1, 'rgba(10,4,0,.55)'); x.fillStyle = q; x.fillRect(0, 0, W, H); }));
  },
  // Imperium, Campaign night: a war camp under the stars
  camp({ g, w, d, hw, hd, rnd, paint, blob, floor, add, std, cyl, box, flame, lamp, glow, barrel, crate, stars }){
    floor(900, 1, (x, n, u) => { x.fillStyle = '#1b2417'; x.fillRect(0, 0, n, n); for(let i = 0; i < 26000; i++){ const v = rnd(); x.strokeStyle = v > .5 ? `rgba(80,105,60,${rnd() * .4})` : `rgba(0,0,0,${rnd() * .45})`; x.lineWidth = 1.2; const a = rnd() * n, b = rnd() * n; x.beginPath(); x.moveTo(a, b); x.lineTo(a + rnd() * 5 - 2.5, b - 3 - rnd() * 5); x.stroke(); }
      for(let i = 0; i < 60; i++) blob(x, n / 2 + (rnd() - .5) * 300 * u, n / 2 + (rnd() - .5) * 240 * u, (20 + rnd() * 40) * u, [[0, 'rgba(82,62,40,.4)'], [1, 'rgba(82,62,40,0)']]); blob(x, n / 2, n / 2, 190 * u, [[0, 'rgba(255,150,60,.16)'], [1, 'rgba(255,150,60,0)']]); blob(x, n / 2, n / 2, n * .7, [[0, 'rgba(0,0,0,0)'], [.35, 'rgba(3,5,12,.35)'], [1, 'rgba(3,5,12,.95)']]); });
    const wood = std('#4a3320'), iron = std('#2c2a2c', { metalness: .7, roughness: .5 });
    for(const [x, z] of [[-hw - 17, -20], [hw + 17, -20], [-hw - 30, 48], [hw + 30, 48]]){ cyl(1.2, 1.5, 66, wood, x, FLOOR + 33, z, 10); cyl(4.4, 2.2, 7, iron, x, 5.5, z, 12); flame(x, 11, z, 2.6); if(z < 0) lamp(x, 18, z, '#ff9440', 260, 150); }
    barrel(hw + 40, 18); crate(-hw - 40, 16, 28, .5); crate(-hw - 36, -52, 22, .1);
    // tents of plain canvas, lit from within, further off
    const cloth = paint(1024, 256, (x, W, H) => { x.fillStyle = '#a08a64'; x.fillRect(0, 0, W, H); for(let i = 0; i < 16; i++){ x.fillStyle = `rgba(60,40,20,${.1 + rnd() * .18})`; x.fillRect(i * W / 16, 0, W / 16, H); x.fillStyle = 'rgba(40,26,14,.7)'; x.fillRect(i * W / 16, 0, 3, H); } const q = x.createLinearGradient(0, 0, 0, H); q.addColorStop(0, 'rgba(20,16,20,.55)'); q.addColorStop(.8, 'rgba(255,150,60,.12)'); q.addColorStop(1, 'rgba(110,30,26,.95)'); x.fillStyle = q; x.fillRect(0, 0, W, H); });
    for(const [x, z, r] of [[-190, -120, 58], [-70, -235, 64], [95, -230, 60], [205, -110, 56], [-230, 40, 50], [235, 50, 52]]){ add(new T.ConeGeometry(r, r * .95, 16, 1, true), std('#fff', { map: cloth, side: T.DoubleSide, roughness: 1 }), x, FLOOR + r * .92, z); add(new T.CylinderGeometry(r, r * 1.02, r * .46, 16, 1, true), std('#fff', { map: cloth, side: T.DoubleSide, roughness: 1 }), x, FLOOR + r * .22, z); glow(x * .82, FLOOR + 20, z * .82, 70, '#ff8a3a', .3); }
    stars(700, 480, 1.7); stars(90, 470, 3, '#cfe0ff');
  },
  // Imperium, Rulebook stone: a marble hall in daylight
  hall({ hw, hd, rnd, paint, blob, floor, walls, add, std, cyl, box, plant }){
    floor(560, .35, (x, n, u) => { const s = 40 * u; x.fillStyle = '#b9b3a7'; x.fillRect(0, 0, n, n); for(let i = -1; i * s < n; i++) for(let j = -1; j * s < n; j++){ x.fillStyle = (i + j) % 2 ? `rgba(110,100,88,${.3 + rnd() * .1})` : `rgba(255,255,255,${.12 + rnd() * .14})`; x.fillRect(i * s, j * s, s, s); x.save(); x.beginPath(); x.rect(i * s, j * s, s, s); x.clip(); x.strokeStyle = 'rgba(110,104,96,.22)'; x.lineWidth = 1.6; for(let k = 0; k < 3; k++){ let a = i * s + rnd() * s, b = j * s; x.beginPath(); x.moveTo(a, b); for(let q = 0; q < 6; q++){ a += (rnd() - .5) * s * .4; b += s / 5; x.lineTo(a, b); } x.stroke(); } x.restore(); x.strokeStyle = 'rgba(100,94,86,.45)'; x.lineWidth = 2; x.strokeRect(i * s, j * s, s, s); }
      const R = [(hw + 44) * u, (hd + 36) * u]; for(const [o, t, c] of [[0, 9, '#6b6962'], [22, 3, '#a8853f']]){ x.strokeStyle = c; x.lineWidth = t; x.strokeRect(n / 2 - R[0] + o, n / 2 - R[1] + o, 2 * (R[0] - o), 2 * (R[1] - o)); }
      x.save(); x.translate(n / 2, n / 2); x.rotate(-.35); for(let i = -4; i < 5; i++){ x.fillStyle = 'rgba(255,240,200,.2)'; x.fillRect(i * 95 * u, -n, 38 * u, 2 * n); } x.restore(); });
    const stone = std('#d5d0c5', { roughness: .6, flatShading: true }), base = std('#beb8ab', { roughness: .6 });
    const column = (x, z) => { box(30, 8, 30, base, x, FLOOR + 4, z); cyl(12.6, 13.6, 5, base, x, FLOOR + 10, z, 28); cyl(10, 11.6, 170, stone, x, FLOOR + 97, z, 18); cyl(15, 10.5, 9, base, x, FLOOR + 186, z, 28); box(32, 7, 32, base, x, FLOOR + 194, z); };
    for(const s of [-1, 1]) for(const z of [-175, -105, -35, 35]) column(s * (hw + 66), z); for(const x of [-60, 60]) column(x, -190);
    for(const s of [-1, 1]) plant(s * (hw + 24), -16, '#b5653c'); 
    walls(270, 230, paint(2048, 512, (x, W, H) => { const q = x.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#a9c9e8'); q.addColorStop(.72, '#e4eef5'); q.addColorStop(.74, '#c9d3b4'); q.addColorStop(1, '#a6ad92'); x.fillStyle = q; x.fillRect(0, 0, W, H); for(let i = 0; i < 22; i++) blob(x, rnd() * W, H * (.1 + rnd() * .4), 60 + rnd() * 90, [[0, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']], .35); for(let i = 0; i < 60; i++){ x.fillStyle = `rgba(${90 + rnd() * 40},${115 + rnd() * 30},80,.75)`; x.beginPath(); x.ellipse(rnd() * W, H * .74, 9 + rnd() * 26, 5 + rnd() * 14, 0, 0, 7); x.fill(); } }), { emissive: '#ffffff', emissiveIntensity: .12 });
  },
  // Captain's Chair, Console: a starship's observation lounge
  lounge({ g, w, d, hw, hd, rnd, paint, blob, floor, walls, add, std, box, cyl, console_, stars, glow, lives }){
    floor(560, .5, (x, n, u) => { x.fillStyle = '#131c2c'; x.fillRect(0, 0, n, n); const s = 35 * u; for(let i = 0; i * s < n; i++) for(let j = 0; j * s < n; j++){ x.fillStyle = `rgba(${rnd() > .5 ? '120,160,220' : '0,0,0'},${rnd() * .1})`; x.fillRect(i * s, j * s, s, s); x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 3; x.strokeRect(i * s, j * s, s, s); x.strokeStyle = 'rgba(140,180,240,.12)'; x.lineWidth = 1.2; x.strokeRect(i * s + 3, j * s + 3, s - 6, s - 6); }
      blob(x, n / 2, n / 2, n * .7, [[0, 'rgba(70,130,220,.22)'], [.45, 'rgba(10,20,40,.1)'], [1, 'rgba(1,3,8,.94)']]);
      x.save(); x.shadowColor = '#4fc3f7'; x.shadowBlur = 34; x.strokeStyle = '#8fdcff'; x.lineWidth = 5; for(const o of [22, 27]){ x.beginPath(); x.roundRect(n / 2 - (hw + o) * u, n / 2 - (hd + o - 4) * u, 2 * (hw + o) * u, 2 * (hd + o - 4) * u, 24 * u); x.stroke(); } x.restore(); });
    const body = std('#1b2a44', { metalness: .5, roughness: .45 }), map = paint(1024, 256, (x, W, H) => panel(x, W, H, ['#2f86c9', '#7cc4ff', '#dfeaff', '#f0b45a'], rnd));
    for(const s of [-1, 1]){ console_(s * (hw + 46), -26, -s * Math.PI / 2, 74, body, map); console_(s * (hw + 46), 58, -s * Math.PI / 2, 62, body, map); glow(s * (hw + 40), FLOOR + 48, -26, 80, '#3f8fd8', .16); }
    const map2 = paint(4096, 1024, (x, W, H) => { nightSky(x, W, H, rnd); });
    const wall = paint(4096, 1024, (x, W, H) => { x.fillStyle = '#16233a'; x.fillRect(0, 0, W, H); const b = W / 16; for(let i = 0; i < 16; i++){ x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(i * b, 0, 7, H); x.fillStyle = '#4fc3f7'; x.fillRect(i * b + 14, 60, 5, H - 120); x.clearRect(i * b + 34, 170, b - 62, H - 420); x.strokeStyle = '#31517f'; x.lineWidth = 10; x.strokeRect(i * b + 34, 170, b - 62, H - 420); } });
    const sky = walls(262, 230, map2, { color: '#ffffff', emissive: '#ffffff', emissiveMap: map2, emissiveIntensity: .9, fog: false }); map2.wrapS = T.RepeatWrapping; lives.push(t => { map2.offset.x = (t * .0006) % 1; }); walls(238, 230, wall, { transparent: true });
    // a planet outside the front window
    const planet = add(new T.SphereGeometry(38, 40, 28), std('#fff', { roughness: 1, fog: false, map: paint(1024, 512, (x, W, H) => { x.fillStyle = '#1d5a96'; x.fillRect(0, 0, W, H); for(let i = 0; i < 90; i++) blob(x, rnd() * W, rnd() * H, 20 + rnd() * 90, [[0, rnd() > .5 ? 'rgba(70,130,80,.7)' : 'rgba(240,248,255,.6)'], [1, 'rgba(0,0,0,0)']], .35); }) }), 112, 34, -212); planet.rotation.z = .3; lives.push(t => { planet.rotation.y = t * .02; });
  },
  // Captain's Chair, Bridge: consoles in orange and violet around the captain's table
  bridge({ hw, hd, rnd, paint, blob, floor, walls, add, std, console_, glow, lives }){
    floor(560, 1, (x, n, u) => { x.fillStyle = '#2a2028'; x.fillRect(0, 0, n, n); for(let i = 0; i < 40000; i++){ x.fillStyle = rnd() > .5 ? 'rgba(255,200,220,.05)' : 'rgba(0,0,0,.22)'; x.fillRect(rnd() * n, rnd() * n, 3, 3); }
      const arc = (r, t, c) => { x.strokeStyle = c; x.lineWidth = t * u; x.beginPath(); x.ellipse(n / 2, n / 2, (hw + r) * u, (hd + r) * u, 0, 0, 7); x.stroke(); }; arc(44, 26, '#3f3442'); arc(31, 1.6, '#ff9c3a'); arc(58, 1.6, '#cc99cc'); blob(x, n / 2, n / 2, n * .7, [[0, 'rgba(255,170,90,.14)'], [.5, 'rgba(0,0,0,.15)'], [1, 'rgba(0,0,0,.95)']]); });
    const body = std('#3a2d3b', { roughness: .6 }), map = paint(1024, 256, (x, W, H) => panel(x, W, H, ['#ff9c3a', '#cc99cc', '#99ccff', '#ffcc99', '#cc6666'], rnd));
    for(const s of [-1, 1]){ console_(s * (hw + 47), -30, -s * Math.PI / 2 + s * .12, 76, body, map); console_(s * (hw + 47), 56, -s * Math.PI / 2 - s * .12, 66, body, map); glow(s * (hw + 40), FLOOR + 48, -26, 80, '#ff9c3a', .13); }
    walls(238, 230, paint(4096, 1024, (x, W, H) => { x.fillStyle = '#221a24'; x.fillRect(0, 0, W, H); for(let i = 0; i < 8; i++){ x.save(); x.translate(i * W / 8 + 24, 380); panel(x, W / 8 - 48, 380, ['#ff9c3a', '#cc99cc', '#99ccff', '#ffcc99', '#cc6666'], rnd); x.restore(); x.fillStyle = '#ffd9a8'; x.fillRect(i * W / 8 + 24, 330, W / 8 - 48, 8); } }), { emissive: '#ffffff', emissiveIntensity: .05 });
    // the main viewer
    const map2 = paint(1024, 512, (x, W, H) => nightSky(x, W, H, rnd)); map2.wrapS = T.RepeatWrapping; const v = add(new T.PlaneGeometry(190, 84), new T.MeshBasicMaterial({ map: map2, toneMapped: false, fog: false }), 0, 32, -206); add(new T.BoxGeometry(200, 94, 4), std('#5a4a5c'), 0, 32, -209); lives.push(t => { map2.offset.x = (t * .004) % 1; });
  },
  // Captain's Chair, Rulebook: a bright briefing room
  briefing({ hw, hd, rnd, paint, blob, floor, walls, std, plant, console_ }){
    floor(560, .95, (x, n, u) => { x.fillStyle = '#aca698'; x.fillRect(0, 0, n, n); for(let i = 0; i < 40000; i++){ x.fillStyle = rnd() > .5 ? 'rgba(255,255,255,.12)' : 'rgba(90,80,60,.08)'; x.fillRect(rnd() * n, rnd() * n, 3, 3); }
      const ring = (o, t, c) => { x.strokeStyle = c; x.lineWidth = t * u; x.beginPath(); x.roundRect(n / 2 - (hw + o) * u, n / 2 - (hd + o - 4) * u, 2 * (hw + o) * u, 2 * (hd + o - 4) * u, 30 * u); x.stroke(); }; ring(30, 9, '#1c3d6e'); ring(39, 1.6, '#c8202f'); blob(x, n / 2, n / 2, n * .7, [[0, 'rgba(255,255,255,.25)'], [1, 'rgba(255,255,255,0)']]); });
    const map = paint(1024, 256, (x, W, H) => panel(x, W, H, ['#2b63b8', '#7ea7e0', '#c8202f', '#dfe6ee'], rnd)); for(const s of [-1, 1]){ plant(s * (hw + 22), -34, '#f1efe9'); console_(s * (hw + 60), 22, -s * Math.PI / 2, 84, std('#eceae4', { roughness: .5 }), map); }
    walls(244, 230, paint(4096, 1024, (x, W, H) => { x.fillStyle = '#e6e1d6'; x.fillRect(0, 0, W, H); const b = W / 12; for(let i = 0; i < 12; i++){ const q = x.createLinearGradient(0, 160, 0, H - 260); q.addColorStop(0, '#7fb4e6'); q.addColorStop(1, '#eaf4fb'); x.fillStyle = q; x.beginPath(); x.roundRect(i * b + 30, 160, b - 60, H - 420, 40); x.fill(); x.strokeStyle = '#1c3d6e'; x.lineWidth = 8; x.stroke(); } x.fillStyle = '#1c3d6e'; x.fillRect(0, H - 180, W, 26); }), { emissive: '#ffffff', emissiveIntensity: .1 });
  },
};
