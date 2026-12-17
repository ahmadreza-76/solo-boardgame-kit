// Sign in / create account form for the stand-alone (Firebase) build.
// Used in Settings and in the sheet the title screen opens while signed out.
import { useState } from 'preact/hooks';
import { S, emit, toast } from './store.js';
import { SV, signIn, signUp, resetPassword } from './saves.js';
import { Sheet } from './Setup.jsx';

const AUTHERR = { 'auth/invalid-credential':'Wrong email or password.', 'auth/wrong-password':'Wrong email or password.', 'auth/user-not-found':'No account with that email.',
  'auth/invalid-email':'That email address doesn’t look right.', 'auth/too-many-requests':'Too many tries. Wait a minute and try again.',
  'auth/network-request-failed':'No internet connection. You can keep playing; sign in once you’re online.',
  'auth/email-already-in-use':'There is already an account with that email. Sign in instead.', 'auth/weak-password':'Pick a password of at least 6 characters.',
  'auth/operation-not-allowed':'New accounts can’t be made right now.', 'auth/admin-restricted-operation':'New accounts can’t be made right now.' };

export function AuthForm({ start, onDone }){
  const [mode, setMode] = useState(start || 'in');   // 'in' | 'up'
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const up = mode === 'up';
  const go = async e => { e.preventDefault(); setMsg('');
    if(up && pw !== pw2) return setMsg('The two passwords don’t match.');
    if(up && pw.length < 6) return setMsg(AUTHERR['auth/weak-password']);
    setBusy(true);
    try { await (up ? signUp : signIn)(email, pw); setPw(''); setPw2(''); toast(up ? 'Account made. Your games on this device are uploading.' : 'Signed in. Syncing your games.'); onDone && onDone(); }
    catch(err){ setMsg(AUTHERR[err.code] || (up ? 'Could not make the account (' : 'Could not sign in (') + (err.code || err.message) + ').'); }
    setBusy(false); };
  const swap = m => { setMode(m); setMsg(''); };
  return (
    <form class="signin" onSubmit={go}>
      <div class="seg au-tabs" role="tablist">
        <button type="button" role="tab" class={up ? '' : 'on'} aria-selected={!up} onClick={() => swap('in')}>Sign in</button>
        <button type="button" role="tab" class={up ? 'on' : ''} aria-selected={up} onClick={() => swap('up')}>Create account</button>
      </div>
      <p class="muted small">{up ? 'Make an account with your email and a password, then sign in with it on your other devices. The games already on this device upload to your new account.'
        : 'Sign in once on each device. Your games save on the device either way, and upload as soon as you’re signed in and online.'}</p>
      <div class="si-row">
        <input type="email" autocomplete={up ? 'email' : 'username'} placeholder="Email" value={email} onInput={e => setEmail(e.target.value)} required />
        <input type="password" autocomplete={up ? 'new-password' : 'current-password'} placeholder={up ? 'Password (6+ characters)' : 'Password'} value={pw} onInput={e => setPw(e.target.value)} required />
        {up && <input type="password" autocomplete="new-password" placeholder="Password again" value={pw2} onInput={e => setPw2(e.target.value)} required />}
        <button class="btn primary" disabled={busy}>{busy ? (up ? 'Creating…' : 'Signing in…') : (up ? 'Create account' : 'Sign in')}</button>
      </div>
      {msg && <p class="note warn">{msg}</p>}
      {!up && <button type="button" class="linkbtn small" onClick={async () => { if(!email) return setMsg('Type your email first.'); try { await resetPassword(email); setMsg('Password reset email sent.'); } catch(err){ setMsg(AUTHERR[err.code] || 'Could not send the reset email.'); } }}>Forgot password?</button>}
    </form>
  );
}

export const openAuth = () => { S.ui.auth = true; emit(); };
export function AuthSheet(){
  const close = () => { S.ui.auth = false; emit(); };
  if(SV.user) return null;
  return <Sheet title="Sync between devices" cls="au" onClose={close}><AuthForm onDone={close} /></Sheet>;
}
