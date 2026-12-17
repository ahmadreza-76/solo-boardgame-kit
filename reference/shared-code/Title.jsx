import { useState } from 'preact/hooks';
import { NATIONS, NATION_LIST } from '../engine/cardinfo.js';
import { S, emit, continueTarget, resumeId, campaignGo, loadable } from './store.js';
import { SV, diffName } from './saves.js';
import * as CP from './campaign.js';
import { VsArt, cardImg } from './Card.jsx';
import { LoadSheet, campaignStep } from './Load.jsx';
import { AuthSheet, openAuth } from './Auth.jsx';

// the title screen: a fan of power cards dealt on the table, the logo, then the menu
const SYNC = { on:['ok', 'Synced'], connecting:['wait', 'Connecting…'], offline:['warn', 'Offline'], full:['warn', 'Sync full'], local:['off', 'This device only'], signedout:['off', 'Not signed in'] };
const shuffled = a => { const b = a.slice(); for(let i = b.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

function pickFan(mid){
  const rest = shuffled(NATION_LIST.filter(n => n !== mid && cardImg(NATIONS[n].power)));
  const c = mid && NATIONS[mid] ? mid : rest.shift();
  return [rest[0], rest[1], c, rest[2], rest[3]];
}

export const goScreen = s => { S.ui.screen = s; S.ui.modal = null; emit(); };

export function Title(){
  const ct = continueTarget(); const saved = ct && ct.game; const camp = ct && ct.camp;
  const { games, camps } = loadable(); const nLoad = games.length + camps.length;
  const [fan] = useState(() => pickFan(saved ? saved.player : camp && camp.nation));
  const anim = S.prefs.anim !== false;
  const [k, t] = SYNC[SV.sync] || SYNC.local;
  const fresh = mode => { S.ui.setup = { mode }; S.ui.ngo = null; S.ui.ngc = null; S.ui.ngn = null; goScreen('home'); };
  return (
    <main class={`title${anim ? ' deal' : ''}`}>
      <div class="t-fan" aria-hidden="true">
        {fan.map((n, i) => n && <img key={n} class={`f${i}`} src={cardImg(NATIONS[n].power)} alt="" draggable={false} />)}
      </div>
      <div class="t-logo">
        <h1>Imperium</h1>
        <div class="t-solo">Solo</div>
        <small>Classics · Legends · Horizons</small>
      </div>
      <nav class="t-menu" aria-label="Main menu">
        {saved && <button class="t-cont" onClick={() => resumeId(saved.id)}>
          <VsArt a={saved.player} b={saved.bot} NATIONS={NATIONS} bTxt={saved.bot ? null : 'Practice'} />
          <span class="t-cbar"><span class="t-ct"><b>Continue</b><small>{saved.player} vs {saved.bot ? saved.bot + ' bot' : 'practice'} · Round {saved.round}{saved.difficulty ? ' · ' + diffName(saved.difficulty) : ''}{saved.campaign ? ' · Campaign game ' + saved.campaign.no : ''}</small></span>
          <span class="t-go" aria-hidden="true">▶</span></span>
        </button>}
        {camp && <button class="t-cont" onClick={() => campaignGo(camp)}>
          <VsArt a={camp.nation} b={null} NATIONS={NATIONS} bTxt={'Game ' + CP.nextNo(camp)} />
          <span class="t-cbar"><span class="t-ct"><b>Continue campaign</b><small>{camp.nation} · {camp.wins} won, {camp.losses} lost · {campaignStep(camp)}</small></span>
          <span class="t-go" aria-hidden="true">▶</span></span>
        </button>}
        <div class="t-row">
          <button class={`t-plq${ct ? '' : ' main'}`} onClick={() => fresh('game')}><i aria-hidden="true">⚔</i>New game</button>
          <button class="t-plq" onClick={() => fresh('campaign')}><i aria-hidden="true">✦</i>New campaign</button>
          <button class="t-plq t-load" disabled={!nLoad} onClick={() => { S.ui.load = 'auto'; emit(); }} title={nLoad ? 'Ongoing games and campaigns' : 'Nothing in progress yet'}><i aria-hidden="true">❧</i>Load{nLoad ? <em class="t-n">{nLoad}</em> : null}</button>
        </div>
        <div class="t-links">
          <button class="linkbtn" onClick={() => goScreen('games')}>History</button>
          <button class="linkbtn" onClick={() => goScreen('nations')}>Nations</button>
          <button class="linkbtn" onClick={() => goScreen('rules')}>Rules</button>
          <button class="linkbtn" onClick={() => goScreen('settings')}>Settings</button>
        </div>
      </nav>
      {SV.backend === 'firebase' && (SV.sync === 'signedout'
        ? <button class="t-sync t-login" onClick={openAuth}><i aria-hidden="true">☁</i>Log in to sync between devices</button>
        : <p class={`t-sync sync s-${k}`} role="status"><i aria-hidden="true" />{t}</p>)}
      {S.ui.load && <LoadSheet />}
      {S.ui.auth && <AuthSheet />}
    </main>
  );
}
