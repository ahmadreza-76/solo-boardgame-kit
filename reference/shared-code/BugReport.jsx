// "Report a bug" sheet (game menu). The same file is used by the Imperium and Captain's Chair apps.
// A report is stored in the game's Firestore `bugReports` collection (create only: the app can never
// read, change or delete one). The reporter sees everything that is sent before pressing Send.
import { useState } from 'preact/hooks';
import { SV, exportCode, canReport, sendReport } from './saves.js';

const VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
const MAX_TEXT = 4000, MAX_CODE = 700000, LOG_LINES = 25, COOLDOWN = 60000;
const CK = 'bugreport-last';

// last log lines as plain strings (Firestore: no undefined values, no nested arrays)
function logLines(G){
  const L = (G && Array.isArray(G.log)) ? G.log.slice(-LOG_LINES) : [];
  return L.map(e => String(e && typeof e === 'object' ? (e.msg ?? '') : (e ?? '')).replace(/<[^>]*>/g, '').slice(0, 400));
}
const waitLeft = () => { try { return Math.max(0, (+localStorage.getItem(CK) || 0) + COOLDOWN - Date.now()); } catch(e){ return 0; } };

// game: 'imperium' | 'captains-chair'; G: the open game (or null); beforeSend: e.g. save the game first
export function BugReport({ game, gameName, G, beforeSend, onClose }){
  const [txt, setTxt] = useState('');
  const [state, setState] = useState('edit');   // edit | sending | sent | error
  const [err, setErr] = useState('');
  const [details, setDetails] = useState(false);
  const code = G && G.gid ? exportCode([G.gid]) : '';
  const big = code.length > MAX_CODE;
  const log = logLines(G);
  const email = SV.user && SV.user.email;

  if(!canReport()) return <div class="bugrep"><h3>Report a bug</h3>
    <p class="muted small">Bug reports can only be sent from the installed app (the web address of this game), not from this copy.</p>
    <button class="btn" onClick={onClose}>Close</button></div>;

  if(state === 'sent') return <div class="bugrep"><h3>Thank you!</h3>
    <p>Your bug report was sent. We will look into it.</p>
    <button class="btn primary" onClick={onClose}>Back to the game</button></div>;

  const send = async () => {
    const d = txt.trim();
    if(!d){ setErr('Please describe what went wrong.'); return; }
    const w = waitLeft();
    if(w){ setErr(`You just sent a report. Please wait ${Math.ceil(w / 1000)} seconds before sending another.`); return; }
    if(typeof navigator !== 'undefined' && navigator.onLine === false){ setErr('You are offline. Connect to the internet and press Send again (your text stays here).'); return; }
    setErr(''); setState('sending');
    try { if(beforeSend) beforeSend(); } catch(e){}
    const c = G && G.gid ? exportCode([G.gid]) : '';
    const r = { game, description: d.slice(0, MAX_TEXT), version: String(VERSION).slice(0, 60), log,
      agent: (typeof navigator !== 'undefined' ? navigator.userAgent : '').slice(0, 300) };
    if(c && c.length <= MAX_CODE) r.saveCode = c;
    else if(c) r.note = 'save code too large to attach';
    try {
      await Promise.race([sendReport(r), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 20000))]);
      try { localStorage.setItem(CK, String(Date.now())); } catch(e){}
      setState('sent');
    } catch(e){
      console.warn('bug report', e);
      setState('edit');
      setErr(e && e.code === 'permission-denied' ? 'The report could not be sent. If you sent one a moment ago, wait a minute and try again.'
        : 'The report could not be sent. Check your connection and press Send again (your text stays here).');
    }
  };

  return <div class="bugrep">
    <h3>Report a bug</h3>
    <p class="muted small">Describe what happened and what you expected instead. The details below are sent with it so the game can be checked at this exact point.</p>
    <textarea class="codebox bugtxt" rows="6" maxLength={MAX_TEXT} value={txt} placeholder="What went wrong?" aria-label="Bug description"
      onInput={e => setTxt(e.target.value)} disabled={state === 'sending'} />
    <div class="bugsent">
      <b>Sent with your report</b>
      <ul class="small">
        <li>Game: {gameName}</li>
        <li>App version: {VERSION}</li>
        <li>{code ? (big ? 'Save code: this game is too large to attach' : `Save code of this game (${Math.ceil(code.length / 1024)} KB)`) : 'No save code (no game open)'}</li>
        <li>Last {log.length} lines of the game log</li>
        <li>Browser: {(typeof navigator !== 'undefined' ? navigator.userAgent : '').slice(0, 80)}…</li>
        <li>{email ? `Your email: ${email}` : 'Your email: not sent (you are not signed in)'}</li>
      </ul>
      {log.length ? <button class="btn ghost small" onClick={() => setDetails(!details)}>{details ? 'Hide' : 'Show'} the log lines</button> : null}
      {details ? <pre class="codebox buglog">{log.join('\n')}</pre> : null}
    </div>
    {err ? <p class="bugerr" role="alert">{err}</p> : null}
    <div class="acts">
      <button class="btn primary" onClick={send} disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send'}</button>
      <button class="btn" onClick={onClose} disabled={state === 'sending'}>Cancel</button>
    </div>
  </div>;
}
