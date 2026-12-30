// Puts the 3D table (src/three/table3d.js) on the page: loads its bundle once, creates the scene, hands it every new state.
// Shared by every game app: it knows no game. Fix it here too when you fix it in an app.
import { useEffect, useRef, useState, useLayoutEffect } from 'preact/hooks';

// The build gives the bundle a name with its content in it: a page that has just been updated must not get the bundle that the
// offline cache saved for the version before. The plain name is for a page whose own bundle is already gone.
const FILE = typeof __T3D_FILE__ === 'undefined' ? 't3d.js' : __T3D_FILE__;
let loading = null;
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => window.__T3D ? ok(window.__T3D) : no(new Error('3D bundle is empty')); s.onerror = () => { s.remove(); no(new Error('3D bundle did not load')); }; document.head.appendChild(s); });
export function load3d(){
  if(window.__T3D) return Promise.resolve(window.__T3D);
  return loading || (loading = script(FILE).catch(e => { if(FILE === 't3d.js') throw e; return script('t3d.js'); }).catch(e => { loading = null; throw e; }));
}
let gl = null;   // can this browser draw 3D at all
export function has3d(){ if(gl == null){ try { const c = document.createElement('canvas'); const x = c.getContext('webgl2'); gl = !!x; const l = x && x.getExtension('WEBGL_lose_context'); if(l) l.loseContext(); } catch(e){ gl = false; } } return gl; }

// cfg: the table's fixed setup and handlers (always the newest ones are called); data: { items, zones, theme };
// follow: { on, set } the switch for the camera that follows the game; views: [name, label, key]; bar, end: what goes in the strip above the table, before and after the camera buttons; onFail(message) when 3D cannot start or stops
export function Table3DHost({ cfg, data, views, label, onFail, bar, end, follow, children }){
  const box = useRef(null), t = useRef(null), live = useRef(cfg); live.current = cfg;
  const tip = useRef(null);
  const [ready, setReady] = useState(false), [at, setAt] = useState('table');
  // a thing with data.tip [name, number] shows it above the mouse while the mouse rests on it
  const showTip = (v, x, y) => { const e = tip.current; if(!e) return; e.hidden = !v; if(!v) return; const r = e.parentNode.getBoundingClientRect(); e.firstChild.textContent = v[1]; e.lastChild.textContent = v[0]; e.style.left = x - r.left + 'px'; e.style.top = y - r.top + 'px'; };
  useEffect(() => {
    let off = false;
    load3d().then(m => {
      if(off || !box.current) return;
      const call = k => (...a) => live.current[k] && live.current[k](...a);
      try {
        t.current = m.createTable(box.current, { ...cfg, onClick: call('onClick'), onHover: (it, x, y, box) => { showTip(it && it.data && it.data.tip, x, y); call('onHover')(it, x, y, box); }, onDrop: call('onDrop'), onDrag: (on, ok) => { const e = box.current; if(e){ e.classList.toggle('t3-drag', !!on); e.classList.toggle('t3-ok', !!(on && ok)); } }, anim: () => live.current.anim(), follow: () => !live.current.follow || live.current.follow(), fan: () => live.current.fan(), onView: v => setAt(v), onLost: () => onFail('The 3D view stopped (the graphics card was reset). Showing the 2D table.') });
      } catch(e){ console.error(e); onFail('3D could not start on this computer. Showing the 2D table.'); return; }
      box.current.__t3 = t.current; setReady(true);
    }).catch(e => { console.error(e); if(!off) onFail('The 3D table could not be loaded. Check your connection and try again.'); });
    return () => { off = true; if(live.current.onHover) live.current.onHover(null); if(t.current) t.current.dispose(); t.current = null; };
  }, []);
  useLayoutEffect(() => { if(t.current) t.current.update(data); });
  useEffect(() => {
    const k = e => { if(e.ctrlKey || e.metaKey || e.altKey || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) || document.querySelector('[aria-modal="true"]')) return; const v = views.find(x => x[2] === e.key); if(v && t.current) t.current.look(v[0]); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  return <div class="t3-col">
    <div class="t3-bar">{bar}<span class="t3-sp" /><div class="t3-views" role="group" aria-label="Camera">{views.map(([v, l, k]) => <button key={v} class={at === v ? 'on' : ''} onClick={() => t.current && t.current.look(v)} title={`Look at: ${l} (key ${k})`}>{l}</button>)}</div>{follow && <button class={'t3-side-btn' + (follow.on ? ' on' : '')} aria-pressed={follow.on} onClick={() => follow.set(!follow.on)} title={follow.on ? 'The camera follows the game. Click to keep it still.' : 'The camera stays where you put it. Click to let it follow the game.'}>Follow: {follow.on ? 'on' : 'off'}</button>}{end}</div>
    <div class="t3-wrap">
      <div class="t3-box" ref={box} role="application" aria-label={label} />
      {!ready && <div class="t3-load" role="status">Setting up the table…</div>}
      <div class="t3-drop" aria-hidden="true"><span>Drop here to play</span></div>
      {children}
      <div class="t3-tip" ref={tip} role="tooltip" hidden><b /><span /></div>
      <div class="t3-help" aria-hidden="true">Drag the table to move<br />Right-drag to turn<br />Wheel to zoom</div>
    </div>
  </div>;
}
