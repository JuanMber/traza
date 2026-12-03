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
//   groups/{code}/members/{uid}       copy of the profile; membership is what grants access
//   groups/{code}/positions/{uid}     last position shared today
//   groups/{code}/runs/{day}/{uid}    pistes the member marked as skied that day: {r: resort, p: piste, t}
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  connectAuthEmulator,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  connectDatabaseEmulator,
  get,
  getDatabase,
  onValue,
  push,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';

import { groupsOf } from '../lib/friends.js';

// Same site as the Vite dev server, so the sign-in redirect is not treated as third party.
const EMULATOR_HOST = 'localhost';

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

  return {
    /** @param {(user: {uid: string, name: string, photo: string|null}|null) => void} callback */
    onUser(callback) {
      return onAuthStateChanged(auth, (user) =>
        callback(user ? { uid: user.uid, name: user.displayName || 'Sin nombre', photo: user.photoURL } : null),
      );
    },
    // A popup works on GitHub Pages; the redirect flow breaks there when third-party storage is
    // blocked. Against the local emulators (same site) a redirect is fine and easier to test.
    signIn: () => (config.emulator ? signInWithRedirect : signInWithPopup)(auth, new GoogleAuthProvider()),
    signOut: () => signOut(auth),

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
    /**
     * @param {string|null} next the group to use afterwards, when the account has another
     * @param {string} day today's key: the runs logged today leave with the member
     */
    leaveGroup(code, next, day) {
      return update(ref(db), {
        [`groups/${code}/runs/${day}/${uid()}`]: null,
        [`groups/${code}/positions/${uid()}`]: null,
        [`groups/${code}/members/${uid()}`]: null,
        [`users/${uid()}/groups/${code}`]: null,
        [`users/${uid()}/group`]: next,
      });
    },

    /**
     * Listens to the group. Returns a function that stops listening.
     * @param {string} day key of the day whose runs are followed (see lib/runs.js)
     * @param {{onName: Function, onMembers: Function, onPositions: Function, onRuns: Function, onError: Function}} handlers raw snapshots
     */
    watchGroup(code, day, { onName, onMembers, onPositions, onRuns, onError }) {
      const stops = [
        onValue(at(`groups/${code}/name`), (snapshot) => onName(snapshot.val()), onError),
        onValue(at(`groups/${code}/members`), (snapshot) => onMembers(snapshot.val()), onError),
        onValue(at(`groups/${code}/positions`), (snapshot) => onPositions(snapshot.val()), onError),
        onValue(at(`groups/${code}/runs/${day}`), (snapshot) => onRuns(snapshot.val()), onError),
      ];
      return () => stops.forEach((stop) => stop());
    },

    /** @param {{lon: number, lat: number, ele: number|null}} position */
    publish(code, { lon, lat, ele }) {
      const value = { lon, lat, t: serverTimestamp() };
      if (Number.isFinite(ele)) value.ele = ele;
      return set(at(`groups/${code}/positions/${uid()}`), value);
    },
    /** Logs a piste the member has just skied. */
    addRun(code, day, { resort, piste }) {
      return set(push(at(`groups/${code}/runs/${day}/${uid()}`)), { r: resort, p: piste, t: serverTimestamp() });
    },
    removeRun: (code, day, runId) => remove(at(`groups/${code}/runs/${day}/${uid()}/${runId}`)),
    /** @param {string|null} name null removes it */
    setGroupName: (code, name) => (name ? set(at(`groups/${code}/name`), name) : remove(at(`groups/${code}/name`))),
    unpublish: (code) => remove(at(`groups/${code}/positions/${uid()}`)),
    /** Deletes someone's position from a previous day (allowed by the rules after 12 h). */
    purge: (code, otherUid) => remove(at(`groups/${code}/positions/${otherUid}`)),
  };
}
