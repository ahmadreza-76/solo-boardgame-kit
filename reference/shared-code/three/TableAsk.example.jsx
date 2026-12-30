// 3D: the question over the table; the cards and piles themselves glow and are clicked there
function TableAsk({ G, pick }){
  const { p, cards, piles, other, multi } = pick, sel = S.ui.sel || [], fx = G.fx;
  const what = [cards.size ? 'card' : '', piles.size ? 'pile' : ''].filter(Boolean).join(' or ');
  return <div class="prompt boardpick t3-pick" role="region" aria-label="Question">
    <div class="ptitle">{p.title}</div>
    {p.text ? <p class="ptext"><Rich text={p.text} /></p> : null}
    <p class="ptext pickhint" role="status">{multi ? `Click the glowing cards: ${sel.length} of ${p.min === p.max ? p.max : 'up to ' + p.max} chosen` : `Click a glowing ${what}`}</p>
    <div class="pbtns">
      {multi ? <button class="btn" disabled={!sel.length || sel.length < p.min || sel.length > p.max} onClick={() => answer({ keys: sel.slice() })}>Confirm{sel.length ? ` ${sel.length}` : ''}</button> : null}
      {other.map(o => <button key={o.key} class="btn" disabled={o.disabled} title={o.why || ''} onClick={() => pickKey(o.key)}><Rich text={o.label} />{o.disabled && o.why ? <small class="why">{o.why}</small> : null}</button>)}
      {p.kind === 'pick' && p.min === 0 ? <button class="btn ghost" onClick={() => answer({ keys: [] })}>None</button> : null}
      <button class="btn ghost" onClick={() => pickList(true)} title="Show all options in a window">Show as list</button>
      {fx.answers.length ? <button class="btn ghost" onClick={back}>Step back</button> : null}
      {CANCELABLE.has(fx.spec.kind) ? <button class="btn ghost" onClick={cancel}>Cancel</button> : null}
    </div>
  </div>;
}
