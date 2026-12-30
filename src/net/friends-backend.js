// Firebase side of the friends feature: Google sign-in and the group in the Realtime Database.
// Loaded on demand, so the map does not pay for the SDK until someone uses it.
//
// Data layout (see database.rules.json):
//   admins/{uid}                      true for the accounts allowed to create groups (set in the console)
//   users/{uid}/group                 the group in use: the one on the map, the one that gets the position
//   users/{uid}/groups/{code}         true for every group this account belongs to
//   users/{uid}/profile               chosen name and avatar ({name, photo?})
//   groups/{code}/created             set once by whoever creates the group; lets people check a code
//   groups/{code}/name                optional name any member can change
//   groups/{code}/meeting/{resort}    optional meeting point any member can change ({name, lon, lat})
//   groups/{code}/members/{uid}       copy of the profile; membership is what grants access
//   groups/{code}/positions/{uid}     last position shared today
import { CapacitorHttp } from '@capacitor/core';
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  connectAuthEmulator,
  getAuth,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  connectDatabaseEmulator,
  get,
  getDatabase,
  onValue,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';

import { groupsOf } from '../lib/friends.js';
import { isNativeApp } from '../platform.js';
import { GOOGLE_WEB_CLIENT_ID } from './firebase-config.js';

// Same site as the Vite dev server, so the sign-in redirect is not treated as third party.
const EMULATOR_HOST = 'localhost';
const NATIVE_WRITE_TIMEOUT_MS = 10000;

/** The Google account chooser of Android: a web popup cannot sign in from inside an app. */
async function loadNativeGoogle() {
  if (!GOOGLE_WEB_CLIENT_ID) throw new Error('missing-client-id');
  const { GoogleSignIn } = await import('@capawesome/capacitor-google-sign-in');
  await GoogleSignIn.initialize({ clientId: GOOGLE_WEB_CLIENT_ID });
  // Wrapped on purpose: a promise that resolved to the plugin itself would call its "then",
  // which Capacitor forwards to Android as a method that does not exist.
  return { plugin: GoogleSignIn };
}

async function nativeSignIn(auth) {
  const { plugin } = await loadNativeGoogle();
  const { idToken } = await plugin.signIn();
  return signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
}

/**
 * Writes a value through Android's own network stack: with the app in the background for a
 * while, Android slows down what the web view sends, and a position must not arrive late.
 */
async function nativeWrite(auth, databaseURL, path, value) {
  // Renewing the token goes through the web view: if that stalls, give up so the fallback runs.
  const late = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), NATIVE_WRITE_TIMEOUT_MS));
  const token = await Promise.race([auth.currentUser.getIdToken(), late]);
  const response = await CapacitorHttp.put({
    url: `${databaseURL}/${path}.json?auth=${encodeURIComponent(token)}`,
    headers: { 'Content-Type': 'application/json' },
    data: value,
    connectTimeout: NATIVE_WRITE_TIMEOUT_MS,
    readTimeout: NATIVE_WRITE_TIMEOUT_MS,
  });
  if (response.status >= 400) throw new Error(`HTTP ${response.status}`);
}

/**
 * @param {object} config Firebase web config; `emulator: true` uses the local emulators
 */
export function createFriendsBackend(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getDatabase(app);
  if (config.emulator) {
    connectAuthEmulator(auth, `http://${EMULATOR_HOST}:9099`, { disableWarnings: true });
    connectDatabaseEmulator(db, EMULATOR_HOST, 9000);
  }
  const uid = () => auth.currentUser?.uid;
  const at = (path) => ref(db, path);
  // The Android app sends positions by another road than everything else, so the two can arrive
  // out of order. Whatever takes the position away waits for the write on its way and makes any
  // later retry void: a late position must never undo "stop sharing".
  let withdrawals = 0;
  let nativeWriting = Promise.resolve();
  const withdraw = () => {
    withdrawals += 1;
    return nativeWriting;
  };

  return {
    /** @param {(user: {uid: string, name: string, photo: string|null}|null) => void} callback */
    onUser(callback) {
      return onAuthStateChanged(auth, (user) =>
        callback(user ? { uid: user.uid, name: user.displayName || 'Sin nombre', photo: user.photoURL } : null),
      );
    },
    // A popup works on GitHub Pages; the redirect flow breaks there when third-party storage is
    // blocked. Against the local emulators (same site) a redirect is fine and easier to test.
    signIn() {
      if (isNativeApp()) return nativeSignIn(auth);
      return (config.emulator ? signInWithRedirect : signInWithPopup)(auth, new GoogleAuthProvider());
    },
    async signOut() {
      // Also forget the account on the device, so the next sign-in can choose another one.
      if (isNativeApp()) await loadNativeGoogle().then(({ plugin }) => plugin.signOut()).catch(() => null);
      await withdraw();
      return signOut(auth);
    },

    /** @returns {Promise<{active: string|null, codes: string[]}>} see groupsOf */
    async myGroups() {
      const [listed, active] = await Promise.all([get(at(`users/${uid()}/groups`)), get(at(`users/${uid()}/group`))]);
      return groupsOf(listed.val(), active.val());
    },
    /** Name of each group (null when it has none or it cannot be read), in the order given. */
    async groupNames(codes) {
      const names = await Promise.all(
        codes.map((code) => get(at(`groups/${code}/name`)).then((snapshot) => snapshot.val(), () => null)),
      );
      return codes.map((code, index) => ({ code, name: typeof names[index] === 'string' ? names[index] : null }));
    },
    /** Makes one of the account's groups the one in use, and makes sure it is on its list. */
    useGroup(code) {
      return update(ref(db), { [`users/${uid()}/group`]: code, [`users/${uid()}/groups/${code}`]: true });
    },
    /** Whether someone created a group with this code (a typo must not create an empty group). */
    async groupExists(code) {
      return (await get(at(`groups/${code}/created`))).exists();
    },
    /** @returns {Promise<{name: string, photo?: string}|null>} the profile saved by this account */
    /** Only administrators (added by hand in the Firebase console) may create groups. */
    async isAdmin() {
      return (await get(at(`admins/${uid()}`))).val() === true;
    },
    async getProfile() {
      const snapshot = await get(at(`users/${uid()}/profile`));
      return snapshot.exists() ? snapshot.val() : null;
    },
    /**
     * Saves the profile and the copy the members of each of the account's groups read.
     * Each group is written on its own, and only where the account really is a member: a group
     * that was deleted, or left from an older version of the app, must not block the others
     * nor be joined again by accident.
     */
    async saveProfile(profile, codes) {
      const me = uid();
      await set(at(`users/${me}/profile`), profile);
      await Promise.all(
        codes.map(async (code) => {
          const entry = at(`groups/${code}/members/${me}`);
          const isMember = await get(entry).then((snapshot) => snapshot.exists(), () => false);
          if (isMember) await set(entry, profile);
        }),
      );
    },
    /**
     * Which of these codes the account is really a member of. The others are taken off its list
     * (they are leftovers: a deleted group, or one left from an older version of the app).
     */
    async pruneGroups(codes) {
      const me = uid();
      const checks = await Promise.all(
        codes.map((code) => get(at(`groups/${code}/members/${me}`)).then((snapshot) => snapshot.exists(), () => false)),
      );
      const stale = codes.filter((_, index) => !checks[index]);
      await Promise.all(stale.map((code) => remove(at(`users/${me}/groups/${code}`)).catch(() => null)));
      return codes.filter((_, index) => checks[index]);
    },
    // Joining and leaving touch several paths in one atomic update, so a lost connection
    // never leaves the account half in a group.
    createGroup(code, profile) {
      return update(ref(db), {
        [`groups/${code}/created`]: serverTimestamp(),
        [`groups/${code}/members/${uid()}`]: profile,
        [`users/${uid()}/groups/${code}`]: true,
        [`users/${uid()}/group`]: code,
      });
    },
    /** Joins a group and puts it in use. The groups the account already had are kept. */
    joinGroup(code, profile) {
      return update(ref(db), {
        [`groups/${code}/members/${uid()}`]: profile,
        [`users/${uid()}/groups/${code}`]: true,
        [`users/${uid()}/group`]: code,
      });
    },
    /** @param {string|null} next the group to use afterwards, when the account has another */
    async leaveGroup(code, next = null) {
      await withdraw();
      return update(ref(db), {
        [`groups/${code}/positions/${uid()}`]: null,
        [`groups/${code}/members/${uid()}`]: null,
        [`users/${uid()}/groups/${code}`]: null,
        [`users/${uid()}/group`]: next,
      });
    },

    /**
     * Listens to the group. Returns a function that stops listening.
     * @param {{resortId: string, onName: Function, onMeeting: Function, onMembers: Function,
     *   onPositions: Function, onError: Function}} handlers raw snapshots; the meeting point is the resort's
     */
    watchGroup(code, { resortId, onName, onMeeting, onMembers, onPositions, onError }) {
      const stops = [
        onValue(at(`groups/${code}/name`), (snapshot) => onName(snapshot.val()), onError),
        // Without permission (database rules from before meeting points) the group simply has none.
        onValue(at(`groups/${code}/meeting/${resortId}`), (snapshot) => onMeeting(snapshot.val()), () => onMeeting(null)),
        onValue(at(`groups/${code}/members`), (snapshot) => onMembers(snapshot.val()), onError),
        onValue(at(`groups/${code}/positions`), (snapshot) => onPositions(snapshot.val()), onError),
      ];
      return () => stops.forEach((stop) => stop());
    },

    /** @param {{lon: number, lat: number, ele: number|null}} position */
    publish(code, { lon, lat, ele }) {
      const value = { lon, lat, t: serverTimestamp() };
      if (Number.isFinite(ele)) value.ele = ele;
      const path = `groups/${code}/positions/${uid()}`;
      if (!isNativeApp()) return set(at(path), value);
      // If the native route fails, the usual one still gets the position there, unless sharing
      // stopped in the meantime.
      const turn = withdrawals;
      const sent = nativeWrite(auth, config.databaseURL, path, { ...value, t: { '.sv': 'timestamp' } }).catch(() =>
        turn === withdrawals ? set(at(path), value) : null,
      );
      nativeWriting = sent.catch(() => null);
      return sent;
    },
    /** @param {string|null} name null removes it */
    setGroupName: (code, name) => (name ? set(at(`groups/${code}/name`), name) : remove(at(`groups/${code}/name`))),
    /** @param {{name: string, lon: number, lat: number}|null} spot null removes it */
    setMeeting: (code, resortId, spot) => set(at(`groups/${code}/meeting/${resortId}`), spot),
    unpublish: (code) => withdraw().then(() => remove(at(`groups/${code}/positions/${uid()}`))),
    /** Deletes someone's position from a previous day (allowed by the rules after 12 h). */
    purge: (code, otherUid) => remove(at(`groups/${code}/positions/${otherUid}`)),
  };
}
