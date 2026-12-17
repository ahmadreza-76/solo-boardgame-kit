// Load: a sheet over the main menu with the ongoing games and the running campaigns, two tabs
import { useState } from 'preact/hooks';
import { NATIONS, CARDS } from '../engine/cardinfo.js';
import { S, emit, resumeId, campaignGo, loadable, toast } from './store.js';
import { SV, deleteGame, diffName } from './saves.js';
import * as CP from './campaign.js';
import { VsArt } from './Card.jsx';
import { Sheet, CampaignBadge } from './Setup.jsx';
import { Timeline } from './Campaign.jsx';

const BOXN = { classics:'Classics', legends:'Legends', horizons:'Horizons' };
export const ago = t => {
  const m = Math.round((Date.now() - (t || 0)) / 60000);
  if(m < 1) return 'just now'; if(m < 60) return m + ' min ago';
  const h = Math.round(m / 60); if(h < 24) return h + ' h ago';
  const d = Math.round(h / 24); if(d < 7) return d === 1 ? 'yesterday' : d + ' days ago';
  try { return new Date(t).toLocaleDateString(undefined, { dateStyle:'medium' }); } catch(e){ return ''; }
};
// what a campaign does next, in words
export function campaignStep(c){
  const open = CP.openGame(c); const award = CP.pendingAward(c);
  if(open) return `Game ${open.campaign?.no} vs ${open.bot} · round ${open.round}`;
  if(award) return `Choose your award for game ${award.no}`;
  return `Game ${CP.nextNo(c)} next · ${diffName(CP.nextDiff(c))}${c.bonus ? ' · double resources' : ''}`;
}

// a delete / abandon button that asks once
function Sure({ label, ask, yes, onYes, text }){
  const [sure, setSure] = useState(false);
  if(!sure) return text ? <button class="btn ghost small" onClick={() => setSure(true)}>{text}</button> : <button class="ld-del" onClick={e => { e.stopPropagation(); setSure(true); }} aria-label={label} title={label}>✕</button>;
  return <span class="ld-sure" onClick={e => e.stopPropagation()}>{ask} <button class="btn danger small" onClick={() => { setSure(false); onYes(); }}>{yes}</button> <button class="btn small" onClick={() => setSure(false)}>No</button></span>;
}

function GameRow({ m }){
  const busy = S.ui.loading === m.id;
  return (
    <li class="ld-row">
      <button class="ld-go" disabled={busy} onClick={() => { S.ui.load = null; resumeId(m.id); }}>
        <VsArt a={m.player} b={m.bot} NATIONS={NATIONS} bTxt={m.bot ? null : '—'} />
        <span class="ld-t">
          <b>{m.player} <i>vs</i> {m.bot ? m.bot + ' bot' : 'practice'}</b>
          <small>{m.campaign ? `Campaign game ${m.campaign.no} · ` : ''}Round {m.round}{m.difficulty ? ' · ' + diffName(m.difficulty) : ''} · {BOXN[m.commons] || m.commons}</small>
          <small class="ld-when">{busy ? 'Loading…' : 'Last played ' + ago(m.updatedAt)}</small>
        </span>
      </button>
      <Sure label="Delete this game" ask="Delete for good?" yes="Delete" onYes={() => { if(S.G && S.G.gid === m.id) S.G = null; deleteGame(m.id); toast('Game deleted.'); }} />
    </li>
  );
}
function CampRow({ c }){
  const open = CP.openGame(c);
  return (
    <li class="ld-row camp">
      <button class="ld-go" onClick={() => { S.ui.load = 'camp:' + c.id; emit(); }}>
        <VsArt a={c.nation} b={open ? open.bot : null} NATIONS={NATIONS} bTxt={open ? null : '?'} />
        <span class="ld-t">
          <b>{c.nation} <small class="muted">· {c.side} side campaign</small></b>
          <CampaignBadge c={c} />
          <small>{campaignStep(c)}</small>
          <small class="ld-when">Started {ago(c.created)} · last played {ago(c.updatedAt)}</small>
        </span>
      </button>
      <i class="ld-chev" aria-hidden="true">›</i>
    </li>
  );
}

// one campaign: where it stands, every game so far with its award, and the one next step
function CampSheet({ c }){
  const open = CP.openGame(c); const award = CP.pendingAward(c);
  const no = CP.nextNo(c);
  const added = c.added.map(id => CARDS[id]?.n).filter(Boolean), removed = c.removed.map(id => CARDS[id]?.n).filter(Boolean);
  const label = open ? `Continue game ${open.campaign?.no} vs ${open.bot}` : award ? `Choose your award for game ${award.no}` : `Start game ${no}`;
  const sub = open ? `Round ${open.round} · last played ${ago(open.updatedAt)}` : award ? 'Add a Commons card you gained, or remove a starting card' : `Pick the bot and play at ${diffName(CP.nextDiff(c))}${c.bonus ? ' with double resources' : ''}`;
  const back = () => { S.ui.load = 'camps'; emit(); };
  return (
    <Sheet title={`${c.nation} campaign`} cls="ld cs" onClose={() => { S.ui.load = null; emit(); }}>
      <button class="linkbtn small cs-back" onClick={back}>‹ All campaigns</button>
      <div class="cs-head">
        <VsArt a={c.nation} b={open ? open.bot : null} NATIONS={NATIONS} bTxt={open ? null : '?'} />
        <div class="cs-info">
          <CampaignBadge c={c} />
          <p class="small">{c.side} side · started {ago(c.created)} at {diffName(c.startDiff)} · next bot plays at <b>{diffName(CP.nextDiff(c))}</b>{c.bonus ? <> · <b>double resources</b> after a loss</> : null}</p>
        </div>
      </div>
      <button class="btn primary big cs-next" onClick={() => { S.ui.load = null; campaignGo(c); }}><b>{label}</b><small>{sub}</small></button>
      <h4>Awards taken</h4>
      {(added.length || removed.length) ? <ul class="cs-awards">
        {added.map((n, i) => <li key={'a' + i}><i class="add">+</i> {n} <small class="muted">added to the starting deck</small></li>)}
        {removed.map((n, i) => <li key={'r' + i}><i class="rem">−</i> {n} <small class="muted">removed from the starting deck</small></li>)}
      </ul> : <p class="muted small">None yet. You choose one after each win.</p>}
      <h4>Games so far</h4>
      <Timeline c={c} />
      <div class="cs-foot"><Sure label="Abandon this campaign" ask={open ? 'Abandon? Its open game ends too. Both stay in History.' : 'Abandon this campaign? It stays in History.'} yes="Abandon" text="Abandon campaign"
        onYes={() => { const og = CP.openGame(c); if(og && S.G && S.G.gid === og.id) S.G = null; CP.abandonCampaign(c.id); S.ui.load = 'camps'; toast('Campaign abandoned. It is in History.'); }} /></div>
    </Sheet>
  );
}

export function LoadSheet(){
  const { games, camps } = loadable();
  if(typeof S.ui.load === 'string' && S.ui.load.startsWith('camp:')){ const c = CP.getCampaign(S.ui.load.slice(5)); if(c && c.state === 'active') return <CampSheet c={c} />; }
  const close = () => { S.ui.load = null; emit(); };
  const tab = S.ui.load === 'camps' || String(S.ui.load).startsWith('camp:') || (S.ui.load !== 'games' && !games.length && camps.length) ? 'camps' : 'games';
  const setTab = t => { S.ui.load = t; emit(); };
  return (
    <Sheet title="Load" cls="ld" onClose={close}>
      <div class="seg ld-tabs" role="tablist">
        <button role="tab" class={tab === 'games' ? 'on' : ''} aria-selected={tab === 'games'} onClick={() => setTab('games')}>Games <small>{games.length}</small></button>
        <button role="tab" class={tab === 'camps' ? 'on' : ''} aria-selected={tab === 'camps'} onClick={() => setTab('camps')}>Campaigns <small>{camps.length}</small></button>
      </div>
      {tab === 'games' ? (games.length ? <ul class="ld-list">{games.map(m => <GameRow key={m.id} m={m} />)}</ul> : <p class="muted">No game in progress.</p>)
        : (camps.length ? <ul class="ld-list">{camps.map(c => <CampRow key={c.id} c={c} />)}</ul> : <p class="muted">No campaign running.</p>)}
      {SV.backend === 'firebase' && !SV.user && <p class="muted small">Games from your other devices show up here once you sign in (Settings or the title screen).</p>}
    </Sheet>
  );
}
