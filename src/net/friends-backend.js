// Firebase side of the friends feature: Google sign-in and the group in the Realtime Database.
// The database is read with plain requests, not with its SDK: see rest.js.
// Loaded on demand, so the map does not pay for the SDK until someone uses it.
//
// Data layout (see database.rules.json):
//   admins/{uid}                      true for the accounts with no limit of groups (set in the console)
//   creators/{uid}/{1-3}              codes of the groups the account created: three at most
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
  deleteUser,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';

import { groupsOf } from '../lib/friends.js';
import { isNativeApp } from '../platform.js';
import { GOOGLE_WEB_CLIENT_ID } from './firebase-config.js';
import { createRest, isDenied } from './rest.js';

// Same site as the Vite dev server, so the sign-in redirect is not treated as third party.
const EMULATOR_HOST = 'localhost';
const NATIVE_WRITE_TIMEOUT_MS = 10000;
const SERVER_TIME = { '.sv': 'timestamp' };
const CREATOR_SLOTS = ['1', '2', '3'];
const RECENT_LOGIN_MS = 4 * 60 * 1000; // Firebase deletes an account only within 5 minutes of signing in

/** The Google account chooser of Android: a web popup cannot sign in from inside an app. */
async function loadNativeGoogle() {
  if (!GOOGLE_WEB_CLIENT_ID) throw new Error('missing-client-id');
  const { GoogleSignIn } = await import('@capawesome/capacitor-google-sign-in');
  await GoogleSignIn.initialize({ clientId: GOOGLE_WEB_CLIENT_ID });
  // Wrapped on purpose: a promise that resolved to the plugin itself would call its "then",
  // which Capacitor forwards to Android as a method that does not exist.
  return { plugin: GoogleSignIn };
}

async function nativeCredential() {
  const { plugin } = await loadNativeGoogle();
  const { idToken } = await plugin.signIn();
  return GoogleAuthProvider.credential(idToken);
}

/**
 * Writes a value through Android's own network stack: with the app in the background for a
 * while, Android slows down what the web view sends, and a position must not arrive late.
 */
async function nativeWrite(rest, path, value) {
  // Renewing the token goes through the web view: if that stalls, give up so the fallback runs.
  const late = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), NATIVE_WRITE_TIMEOUT_MS));
  const url = await Promise.race([rest.urlOf(path), late]);
  const response = await CapacitorHttp.put({
    url,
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
  const rest = createRest({ databaseURL: config.databaseURL, getToken: () => auth.currentUser.getIdToken() });
  if (config.emulator) {
    connectAuthEmulator(auth, `http://${EMULATOR_HOST}:9099`, { disableWarnings: true });
  }
  const uid = () => auth.currentUser?.uid;
  /** Reads something the rules may refuse. Without signal it fails: "I cannot tell" is not a "no". */
  const unlessDenied = (promise, fallback) =>
    promise.catch((error) => {
      if (isDenied(error)) return fallback;
      throw error;
    });
  /** Closes the group that held a place, so the place can be used again. */
  const freeSlot = (code) => (code ? { [`groups/${code}/created`]: null } : {});
  const isMember = (code) => unlessDenied(rest.exists(`groups/${code}/members/${uid()}`), false);
  // Requests can arrive out of order. Whatever takes the position away waits for the one on its
  // way and makes any later retry void: a late position must never undo "stop sharing".
  let withdrawals = 0;
  let writing = Promise.resolve();
  const withdraw = () => {
    withdrawals += 1;
    return writing;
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
      if (isNativeApp()) return nativeCredential().then((credential) => signInWithCredential(auth, credential));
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
      const [listed, active] = await Promise.all([rest.get(`users/${uid()}/groups`), rest.get(`users/${uid()}/group`)]);
      return groupsOf(listed, active);
    },
    /** Name of each group (null when it has none or it cannot be read), in the order given. */
    async groupNames(codes) {
      const names = await Promise.all(
        codes.map((code) => rest.get(`groups/${code}/name`).catch(() => null)),
      );
      return codes.map((code, index) => ({ code, name: typeof names[index] === 'string' ? names[index] : null }));
    },
    /** Makes one of the account's groups the one in use, and makes sure it is on its list. */
    useGroup(code) {
      return rest.update({ [`users/${uid()}/group`]: code, [`users/${uid()}/groups/${code}`]: true });
    },
    /** Whether someone created a group with this code (a typo must not create an empty group). */
    groupExists: (code) => rest.exists(`groups/${code}/created`),
    /** @returns {Promise<{name: string, photo?: string}|null>} the profile saved by this account */
    getProfile: () => rest.get(`users/${uid()}/profile`),
    /**
     * Saves the profile and the copy the members of each of the account's groups read.
     * Each group is written on its own, and only where the account really is a member: a group
     * that was deleted, or left from an older version of the app, must not block the others
     * nor be joined again by accident.
     */
    async saveProfile(profile, codes) {
      const me = uid();
      await rest.set(`users/${me}/profile`, profile);
      await Promise.all(
        codes.map(async (code) => {
          if (await isMember(code)) await rest.set(`groups/${code}/members/${me}`, profile);
        }),
      );
    },
    /**
     * Which of these codes the account is really a member of. The others are taken off its list
     * (they are leftovers: a deleted group, or one left from an older version of the app).
     */
    async pruneGroups(codes) {
      const me = uid();
      const checks = await Promise.all(codes.map(isMember));
      const stale = codes.filter((_, index) => !checks[index]);
      await Promise.all(stale.map((code) => rest.remove(`users/${me}/groups/${code}`).catch(() => null)));
      return codes.filter((_, index) => checks[index]);
    },
    // Joining and leaving touch several paths in one atomic update, so a lost connection
    // never leaves the account half in a group.
    /**
     * Creates a group in one of the account's three places. A place is free again when its group
     * is empty; that group is closed for good, or it could be joined again as a fourth one.
     */
    async createGroup(code, profile) {
      const me = uid();
      const values = {
        [`groups/${code}/created`]: SERVER_TIME,
        [`groups/${code}/members/${me}`]: profile,
        [`users/${me}/groups/${code}`]: true,
        [`users/${me}/group`]: code,
      };
      if ((await unlessDenied(rest.get(`admins/${me}`), null)) === true) return rest.update(values);
      const taken = (await rest.get(`creators/${me}`)) ?? {};
      const slots = [...CREATOR_SLOTS].sort((a, b) => Boolean(taken[a]) - Boolean(taken[b]));
      for (const slot of slots) {
        // Only the rules know whether the group in a taken place is empty: they refuse if it is not.
        const isCreated = await unlessDenied(
          rest.update({ ...values, ...freeSlot(taken[slot]), [`creators/${me}/${slot}`]: code }).then(() => true),
          false,
        );
        if (isCreated) return null;
      }
      throw new Error('too-many-groups');
    },
    /** Joins a group and puts it in use. The groups the account already had are kept. */
    joinGroup(code, profile) {
      return rest.update({
        [`groups/${code}/members/${uid()}`]: profile,
        [`users/${uid()}/groups/${code}`]: true,
        [`users/${uid()}/group`]: code,
      });
    },
    /** @param {string|null} next the group to use afterwards, when the account has another */
    async leaveGroup(code, next = null) {
      await withdraw();
      return rest.update({
        [`groups/${code}/positions/${uid()}`]: null,
        [`groups/${code}/members/${uid()}`]: null,
        [`users/${uid()}/groups/${code}`]: null,
        [`users/${uid()}/group`]: next,
      });
    },

    // What the group shows, asked piece by piece because each one changes at its own pace.
    readPositions: (code) => rest.get(`groups/${code}/positions`),
    readMembers: (code) => rest.get(`groups/${code}/members`),
    readGroupName: (code) => rest.get(`groups/${code}/name`),
    // Without permission (database rules from before meeting points) the group simply has none.
    readMeeting: (code, resortId) => unlessDenied(rest.get(`groups/${code}/meeting/${resortId}`), null),

    /** @param {{lon: number, lat: number, ele: number|null}} position */
    publish(code, { lon, lat, ele }) {
      const value = { lon, lat, t: SERVER_TIME };
      if (Number.isFinite(ele)) value.ele = ele;
      const path = `groups/${code}/positions/${uid()}`;
      const turn = withdrawals;
      const sent = isNativeApp()
        ? // If the native route fails, the usual one still gets the position there, unless sharing
          // stopped in the meantime.
          nativeWrite(rest, path, value).catch(() => (turn === withdrawals ? rest.set(path, value) : null))
        : rest.set(path, value);
      writing = Promise.all([writing, sent.catch(() => null)]);
      return sent;
    },
    /** @param {string|null} name null removes it */
    setGroupName: (code, name) => (name ? rest.set(`groups/${code}/name`, name) : rest.remove(`groups/${code}/name`)),
    /** @param {{name: string, lon: number, lat: number}|null} spot null removes it */
    setMeeting: (code, resortId, spot) => rest.set(`groups/${code}/meeting/${resortId}`, spot),
    unpublish: (code) => withdraw().then(() => rest.remove(`groups/${code}/positions/${uid()}`)),
    /** Deletes someone's position from a previous day (allowed by the rules after 12 h). */
    purge: (code, otherUid) => rest.remove(`groups/${code}/positions/${otherUid}`),

    /**
     * Deletes the account and everything stored about it, in every group it belongs to.
     * Google asks who it is again unless the account has just signed in.
     */
    async deleteAccount() {
      const user = auth.currentUser;
      if (Date.now() - Date.parse(user.metadata.lastSignInTime) > RECENT_LOGIN_MS) {
        if (isNativeApp()) await reauthenticateWithCredential(user, await nativeCredential());
        else await reauthenticateWithPopup(user, new GoogleAuthProvider());
      }
      await withdraw();
      // Asked again: the account may have joined or left groups on another device.
      const listed = Object.keys((await rest.get(`users/${user.uid}/groups`)) ?? {});
      const checks = await Promise.all(listed.map(isMember));
      const codes = listed.filter((_, index) => checks[index]);
      const paths = codes.flatMap((code) => [`groups/${code}/positions/${user.uid}`, `groups/${code}/members/${user.uid}`]);
      await rest.update(Object.fromEntries([...paths, `users/${user.uid}`].map((path) => [path, null])));
      // Places of groups that others still use stay taken: they hold a code and no personal data.
      const taken = Object.entries((await rest.get(`creators/${user.uid}`)) ?? {}).filter(([, code]) => code);
      await Promise.all(
        taken.map(([slot, code]) =>
          unlessDenied(rest.update({ ...freeSlot(code), [`creators/${user.uid}/${slot}`]: null }), null),
        ),
      );
      if (isNativeApp()) await loadNativeGoogle().then(({ plugin }) => plugin.signOut()).catch(() => null);
      await deleteUser(user);
    },
  };
}
