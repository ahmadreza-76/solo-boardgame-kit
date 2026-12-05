// Entry for the stand-alone app on Firebase Hosting: same app, Firebase sync.
import { initFirebase, firebaseBackend } from './firebase.js';
import { useBackend } from './saves.js';
window.__IMP_FIREBASE__ = true;
const cfg = window.__FIREBASE_CONFIG__;
if(cfg){ initFirebase(cfg); useBackend(firebaseBackend); }
import('./main.jsx').then(m => m.boot());
