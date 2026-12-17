// Firebase backend for the stand-alone app (Firebase Hosting build).
// Gives saves.js the same small surface it uses with the claude.ai db:
//   col.doc(id).set/get/delete, col.where(f, '==', v).onSnapshot(next, err)
// Games live at users/<uid>/games/<docId>; the Firestore rules only let the
// signed-in user read and write their own users/<uid> subtree.
import { initializeApp } from 'firebase/app';
import { initializeFirestore, memoryLocalCache, connectFirestoreEmulator, collection, doc, setDoc, getDoc, deleteDoc, query, where, onSnapshot, writeBatch, serverTimestamp } from 'firebase/firestore';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, connectAuthEmulator, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'firebase/auth';

let app, fs, auth;
export function initFirebase(cfg){
  if(app) return;
  app = initializeApp(cfg);
  // saves.js keeps its own copy on the device, so Firestore only needs a memory cache
  fs = initializeFirestore(app, { localCache: memoryLocalCache() });
  auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  const emu = cfg.emulator;   // used by the tests only
  if(emu){ connectFirestoreEmulator(fs, emu.host, emu.firestore); connectAuthEmulator(auth, `http://${emu.host}:${emu.auth}`, { disableWarnings: true }); }
}

const wrapDoc = d => ({ id: d.id, exists: d.exists(), data: () => d.data(), metadata: d.metadata });
function colFor(uid){
  const base = collection(fs, 'users', uid, 'games');
  return {
    doc: id => {
      const r = doc(base, id);
      return { id, get: async () => wrapDoc(await getDoc(r)), set: b => setDoc(r, b), delete: () => deleteDoc(r) };
    },
    where: (f, op, v) => ({
      onSnapshot: (next, err) => onSnapshot(query(base, where(f, op, v)), { includeMetadataChanges: true },
        s => next({ docs: s.docs.map(wrapDoc), size: s.size, empty: s.empty, metadata: s.metadata }),
        e => err && err({ code: e.code === 'permission-denied' ? 'revoked' : 'unavailable', message: e.message })),
    }),
  };
}

// backend interface used by saves.js
export const firebaseBackend = {
  kind: 'firebase',
  onUser(cb){ return onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, email: u.email } : null)); },
  col: uid => colFor(uid),
  signIn: (email, pw) => signInWithEmailAndPassword(auth, email.trim(), pw),
  signUp: (email, pw) => createUserWithEmailAndPassword(auth, email.trim(), pw),
  signOut: () => signOut(auth),
  reset: email => sendPasswordResetEmail(auth, email.trim()),
  // a bug report: create-only in bugReports/<auto id> (see firestore.rules). When signed in, the same
  // batch stamps reportLimits/<uid>, which the rules use for a one-minute cooldown per account.
  async report(data){
    const u = auth.currentUser;
    const d = { ...data, createdAt: serverTimestamp() };
    const b = writeBatch(fs);
    if(u){ d.uid = u.uid; if(u.email) d.email = u.email; b.set(doc(fs, 'reportLimits', u.uid), { last: serverTimestamp() }); }
    const ref = doc(collection(fs, 'bugReports'));
    b.set(ref, d);
    await b.commit();
    return ref.id;
  },
};
