// "Amigos": sign in with Google, join a private group and share your position with it.
// The position is only sent while sharing is on and you are inside the map. What the group shows
// is asked for from time to time (group-feed.js); there is no connection left open.
import {
  agoText,
  cleanAvatar,
  cleanName,
  colorOf,
  initials,
  isPurgeable,
  isToday,
  makeGroupCode,
  normalizeGroupCode,
  readMembers,
  readPositions,
  shouldSend,
} from '../lib/friends.js';
import { describeLocation } from '../lib/location.js';
import { RESORT_PARAM } from '../resorts/index.js';
import { isAtMeetingPoint, readMeeting } from '../lib/meeting.js';
import { avatarFromFile } from './avatar-picker.js';
import { renderFriendsSheet } from './friends-sheet.js';
import { createGroupFeed, forgetMembers } from './group-feed.js';
import { isDenied, isOffline } from '../net/rest.js';

const USED_KEY = 'amigos'; // this device has signed in before: connect on start
const SHARING_KEY = 'amigos-compartir'; // group the user was sharing with when the app closed
const WITHDRAW_KEY = 'amigos-retirar'; // groups whose map still shows us: stopping found no signal
const TICK_MS = 30 * 1000;
const FRESH_MS = 15 * 60 * 1000;
const COPIED_MS = 2500;
const isMobile = () => window.matchMedia('(max-width: 760px)').matches;

const storage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      // Private mode: the feature still works, it just does not remember the choice.
    }
  },
};

function errorText(error) {
  const code = error?.code ?? '';
  if (error?.message === 'missing-group') return 'No hay ningún grupo con ese código. Revísalo.';
  if (error?.message === 'too-many-groups') return 'Ya tienes 3 grupos creados. Podrás crear otro cuando uno se quede sin nadie.';
  if (error?.message === 'still-shared') return 'Sin conexión: tu posición sigue en el mapa del grupo. Inténtalo cuando haya señal.';
  if (error?.message === 'not-image') return 'Ese archivo no es una foto.';
  if (error?.message === 'too-big' || error?.name === 'EncodingError') return 'No se pudo usar esa foto. Prueba con otra.';
  if (error?.message === 'no-name') return 'Escribe un nombre.';
  if (error?.message === 'missing-client-id') return 'A esta versión de la app le falta la configuración para entrar con Google.';
  if (code === 'NO_CREDENTIAL_AVAILABLE') return 'No hay ninguna cuenta de Google en este móvil.';
  if (code === 'PROVIDER_CONFIGURATION_ERROR') return 'Hace falta actualizar los Servicios de Google Play para entrar.';
  if (code === 'auth/unauthorized-domain') return 'Este dominio no está autorizado en Firebase.';
  if (code === 'auth/popup-blocked') return 'El navegador ha bloqueado la ventana de Google. Permite las ventanas emergentes.';
  if (code === 'auth/user-mismatch') return 'Elige la misma cuenta con la que has entrado.';
  if (code === 'auth/network-request-failed' || code === 'NETWORK_ERROR') return 'Sin conexión. Inténtalo de nuevo.';
  // Any other refusal while signing in is about the account or the project, never about a group.
  if (code.startsWith('auth/')) return 'No se pudo entrar con Google. Inténtalo de nuevo.';
  if (code === 'PERMISSION_DENIED' || /permission/i.test(error?.message ?? '')) return 'Sin permiso para ese grupo.';
  return 'Algo ha fallado. Inténtalo de nuevo.';
}

/** Codes of the groups our position still has to be taken off. */
const pendingCodes = () => (storage.get(WITHDRAW_KEY) ?? '').split(',').filter(Boolean);
const setPending = (codes) => storage.set(WITHDRAW_KEY, codes.length > 0 ? codes.join(',') : null);
const addPending = (code) => setPending([...new Set([...pendingCodes(), code])]);
const dropPending = (code) => setPending(pendingCodes().filter((other) => other !== code));

const PENDING_TEXT = 'Sin conexión: tu grupo aún ve tu última posición. Se quitará sola cuando haya señal.';

const isCancelled = (error) =>
  ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'SIGN_IN_CANCELED'].includes(error?.code);

// State that changes on its own (positions, clock); everything else comes from the user.
const DATA_KEYS = new Set(['members', 'positions', 'tick', 'roster', 'groupName', 'groupMeeting', 'meeting']);

/** What the group sees: the saved profile, or the Google name and photo by default. */
function profileOf(saved, user) {
  const name = cleanName(saved?.name) ?? cleanName(user.name) ?? 'Sin nombre';
  const photo = saved ? cleanAvatar(saved.photo) : cleanAvatar(user.photo);
  return { name, photo };
}

function placeText(place, inside, meeting) {
  if (!inside) return 'fuera de este mapa';
  if (isAtMeetingPoint(meeting, place)) return `en ${meeting.name}`;
  return place.nearest ? `junto a ${place.nearest.name}` : `${place.ele} m`;
}

/**
 * Members of the group (except me) with what the sheet and the map need.
 * @param {{members: object[], positions: object[], user: object}} state
 */
function rosterOf({ members, positions, user, meeting }, data, now) {
  const byUid = new Map(positions.filter((p) => isToday(p.t, now)).map((p) => [p.uid, p]));
  return members
    .filter((member) => member.uid !== user?.uid)
    .map((member) => {
      const position = byUid.get(member.uid);
      const place = position ? describeLocation(position, data) : null;
      const inside = Boolean(place?.inside);
      const where = !position
        ? 'Sin posición hoy'
        : `${agoText(position.t, now)} · ${placeText(place, inside, meeting)}`;
      return {
        uid: member.uid,
        name: member.name,
        initials: initials(member.name),
        color: colorOf(member.uid),
        photo: member.photo,
        detail: where,
        fresh: Boolean(position) && now - position.t < FRESH_MS,
        point: inside ? { x: place.x, z: place.z } : null,
        t: position?.t ?? 0,
      };
    })
    .sort((a, b) => b.t - a.t || a.name.localeCompare(b.name, 'es'));
}

/**
 * @param {object} options
 * @param {HTMLElement} options.root the sheet
 * @param {HTMLButtonElement} options.button opens and closes the sheet
 * @param {object} options.config Firebase config
 * @param {object} options.data map data (frame, heightmap, pistes)
 * @param {object} options.store app store: reads `locating` and `me`, sets `locating`
 * @param {object} options.view needs setFriends and flyToPoint
 * @param {string|null} options.invite group code from an invitation link
 * @param {object} options.meeting controller of the meeting point (ui/meeting.js)
 * @param {() => void} [options.onOpen] makes room for the sheet (each app closes its own panels)
 */
export function createFriends({ root, button, config, data, store, view, invite, meeting, onOpen = () => {} }) {
  let state = {
    open: false,
    phase: 'loading',
    user: null,
    group: null, // the group in use
    groups: [], // every group of the account: [{code, name}]
    members: [],
    positions: [],
    roster: [],
    profile: null, // {name, photo}: what the group sees
    deleting: false, // asking whether to delete the account
    editing: false,
    draft: null, // profile being edited
    groupName: null,
    groupMeeting: null, // the group's meeting point in this resort
    renaming: false,
    sharing: false,
    paused: false,
    busy: false,
    copied: false,
    error: null,
    invite,
    meeting: meeting.current(), // the point on the map: the group's or the user's own
  };
  let backend = null;
  let connecting = null;
  let feed = null;
  let unloaded = null; // account whose groups could not be read for lack of signal
  let lastSent = null;
  let pending = 0;
  let userSession = 0;
  const purged = new Set();

  function update(patch) {
    state = { ...state, ...patch };
    if ('members' in patch || 'positions' in patch || 'user' in patch || 'tick' in patch || 'meeting' in patch) {
      state = { ...state, roster: rosterOf(state, data, Date.now()) };
      view.setFriends(state.roster.filter((m) => m.point).map((m) => ({ ...m, ...m.point })));
    }
    root.hidden = !state.open;
    button.setAttribute('aria-expanded', String(state.open));
    const visible = state.roster.filter((m) => m.point).length;
    button.dataset.count = visible > 0 ? String(visible) : '';
    // While the profile form is open, live updates must not rebuild it under the user's fingers.
    const onlyData = Object.keys(patch).every((key) => DATA_KEYS.has(key));
    const isWriting = root.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox])');
    const typing = state.editing || state.renaming || isWriting;
    if (state.open && !(typing && onlyData)) renderFriendsSheet(root, state, handlers);
  }

  /** Tells the map which group is in use, its meeting point and how to change it. */
  function syncMeeting() {
    const code = state.group;
    if (!code) return meeting.setGroup(null);
    const save = (spot) =>
      backend.setMeeting(code, data.resort.id, spot).then(
        () => {
          if (state.group !== code) return;
          feed.meetingSaved();
          update({ groupMeeting: spot });
          syncMeeting();
        },
        (error) => {
          throw new Error(errorText(error), { cause: error });
        },
      );
    return meeting.setGroup({ name: state.groupName, spot: state.groupMeeting, save });
  }

  /** Runs an action against Firebase, showing its failure in the sheet. */
  async function run(task) {
    pending += 1;
    update({ busy: true, error: null });
    try {
      await task();
      pending -= 1;
      update({ busy: pending > 0 });
    } catch (error) {
      pending -= 1;
      update({ busy: pending > 0, error: isCancelled(error) ? null : errorText(error) });
    }
  }

  /** Loads the Firebase chunk once, however many times it is asked for while loading. */
  function connect() {
    connecting ??= import('../net/friends-backend.js').then(({ createFriendsBackend }) => {
      backend = createFriendsBackend(config);
      backend.onUser((user) => run(() => onUser(user)));
    });
    return connecting.catch((error) => {
      connecting = null;
      update({ error: errorText(error) });
    });
  }

  async function onUser(user) {
    const session = ++userSession;
    stopGroup();
    unloaded = null;
    if (!user) {
      update({ user: null, profile: null, groups: [], editing: false, deleting: false, draft: null, phase: 'signedOut' });
      return;
    }
    storage.set(USED_KEY, '1');
    update({ user, phase: 'loading', editing: false });
    let answers;
    try {
      answers = await Promise.all([backend.getProfile(), backend.myGroups()]);
    } catch (error) {
      if (session === userSession && isOffline(error)) unloaded = user;
      throw error;
    }
    const [saved, mine] = answers;
    if (session !== userSession) return; // signed out or switched account meanwhile
    withdrawPending();
    const profile = profileOf(saved, user);
    update({ profile, groups: mine.codes.map((code) => ({ code, name: null })) });
    if (mine.active) {
      watch(mine.active);
      // Keeps the list of groups and the groups' copies of the profile current (and upgrades
      // accounts from before there was a list). Not awaited: opening must never wait for a write.
      backend
        .useGroup(mine.active)
        .then(() => backend.pruneGroups(mine.codes))
        .then((codes) => {
          if (session !== userSession) return null; // another account took over meanwhile
          // Only what was checked: a group joined meanwhile is not in the answer.
          const stale = mine.codes.filter((code) => !codes.includes(code));
          update({ groups: state.groups.filter((group) => !stale.includes(group.code)) });
          refreshGroups();
          return backend.saveProfile(profile, codes);
        })
        .catch((error) => session === userSession && !isOffline(error) && update({ error: errorText(error) }));
    } else {
      update({ phase: 'noGroup', open: state.open || Boolean(state.invite) });
    }
  }

  function onPositions(raw) {
    const positions = readPositions(raw);
    const now = Date.now();
    for (const position of positions) {
      if (!isPurgeable(position.t, now) || purged.has(position.uid)) continue;
      purged.add(position.uid);
      // Best effort: if the server clock disagrees, the stale entry stays hidden and is retried next visit.
      backend.purge(state.group, position.uid).catch(() => purged.delete(position.uid));
    }
    update({ positions });
  }

  const codesOf = () => state.groups.map((group) => group.code);

  /**
   * Loads the names of the account's groups for the switcher. Names only: an answer that
   * arrives late never brings back a group the account has left meanwhile, nor another account's.
   */
  function refreshGroups() {
    const session = userSession;
    backend
      .groupNames(codesOf())
      .then((named) => {
        if (session !== userSession) return;
        const nameOf = new Map(named.map((group) => [group.code, group.name]));
        update({ groups: state.groups.map((group) => ({ ...group, name: nameOf.get(group.code) ?? group.name })) });
      })
      .catch(() => null); // the switcher falls back to the codes
  }

  /** Puts a group the account already belongs to (or has just joined) in use. */
  function open(code) {
    const known = state.groups.find((group) => group.code === code) ?? { code, name: null };
    update({ groups: [known, ...state.groups.filter((group) => group.code !== code)] });
    watch(code);
    refreshGroups();
  }

  /**
   * Leaves the group in use, runs a write that puts another one in use, and opens it.
   * If the write fails the previous group comes back on screen instead of an empty panel.
   */
  async function changeGroup(code, write) {
    const previous = state.group;
    await stopGroup();
    // Sharing is a choice made for one group: it never carries over to the next one.
    storage.set(SHARING_KEY, null);
    try {
      await write();
    } catch (error) {
      if (previous) watch(previous);
      throw error;
    }
    open(code);
  }

  function watch(group) {
    feed?.stop();
    purged.clear();
    update({ phase: 'inGroup', group, invite: state.invite === group ? null : state.invite });
    syncMeeting();
    feed = createGroupFeed({
      code: group,
      resortId: data.resort.id,
      backend,
      isPanelOpen: () => state.open,
      on: {
        onName(raw) {
          update({ groupName: cleanName(raw) });
          syncMeeting();
        },
        onMeeting(raw) {
          update({ groupMeeting: readMeeting(raw) });
          syncMeeting();
        },
        onMembers: (raw) => update({ members: readMembers(raw) }),
        onPositions,
        onError: (error) => update({ error: errorText(error) }),
      },
    });
    if (storage.get(SHARING_KEY) === group) startSharing();
  }

  /**
   * Stops sharing and asking. Call it before leaving: questions about a group you left fail.
   * @returns {Promise<void>} resolves once the position is off the group's maps
   */
  function stopGroup() {
    const unpublished = stopSharing({ keepIntent: false });
    feed?.stop();
    feed = null;
    update({
      group: null,
      groupName: null,
      groupMeeting: null,
      renaming: false,
      members: [],
      positions: [],
      phase: state.user ? 'noGroup' : 'signedOut',
    });
    syncMeeting();
    return unpublished;
  }

  /** Joins a group, keeping the ones the account already has, and puts it in use. */
  async function join(code) {
    if (codesOf().includes(code)) return switchTo(code);
    if (!(await backend.groupExists(code))) throw new Error('missing-group');
    return changeGroup(code, () => backend.joinGroup(code, state.profile));
  }

  async function switchTo(code) {
    if (code !== state.group) await changeGroup(code, () => backend.useGroup(code));
  }

  function startSharing() {
    lastSent = null;
    dropPending(state.group);
    update({ sharing: true, paused: false, error: null });
    storage.set(SHARING_KEY, state.group);
    if (store.get().locating) publishIfDue(store.get().me);
    else store.set({ locating: true });
  }

  /**
   * Takes the position off the group's maps. With `keepIntent` (GPS lost, outside the map)
   * sharing resumes the next time the app opens; otherwise the choice is forgotten.
   */
  function stopSharing({ keepIntent }) {
    if (!state.sharing) return Promise.resolve();
    update({ sharing: false, paused: keepIntent });
    if (!keepIntent) storage.set(SHARING_KEY, null);
    addPending(state.group);
    return withdrawPending().then(() => {
      if (pendingCodes().length > 0) update({ error: PENDING_TEXT });
    });
  }

  /**
   * Takes the position off the map of the groups we stopped sharing with. Without signal it stays
   * pending, even if the app closes, and is tried again until it is done.
   */
  async function withdrawPending() {
    const codes = pendingCodes();
    if (codes.length === 0) return;
    for (const code of codes) {
      try {
        await backend.unpublish(code);
      } catch (error) {
        if (!isDenied(error)) return; // refused: no longer a member, there is nothing left to take off
      }
      dropPending(code);
    }
    if (state.error === PENDING_TEXT) update({ error: null });
  }

  function publishIfDue(me) {
    if (!state.sharing || !me) return;
    const next = { lon: me.lon, lat: me.lat, t: Date.now() };
    if (!shouldSend(lastSent, next)) return;
    lastSent = next;
    backend
      .publish(state.group, { lon: me.lon, lat: me.lat, ele: me.ele })
      .catch((error) => {
        lastSent = null; // try again on the next turn
        if (!isOffline(error)) update({ error: errorText(error) });
      });
  }

  const handlers = {
    close: () => update({ open: false }),
    signIn() {
      storage.set(USED_KEY, '1'); // after a redirect sign-in, reconnect as soon as the page loads
      run(() => backend.signIn());
    },
    signOut: () =>
      run(async () => {
        const group = state.group;
        await stopGroup(); // while still signed in, or the rules refuse to remove the position
        await withdrawPending();
        if (pendingCodes().length > 0) {
          if (group) watch(group);
          throw new Error('still-shared');
        }
        forgetMembers();
        await backend.signOut();
      }),
    create: () =>
      run(async () => {
        const code = makeGroupCode();
        await changeGroup(code, () => backend.createGroup(code, state.profile));
      }),
    join(input) {
      const code = normalizeGroupCode(input);
      if (!code) update({ error: 'El código tiene 8 letras o números, como K7MZ 2QPA.' });
      else run(() => join(code));
    },
    joinInvite: () => run(() => join(state.invite)),
    switchGroup: (code) => run(() => switchTo(code)),
    leave: () =>
      run(async () => {
        const group = state.group;
        const [next = null] = codesOf().filter((code) => code !== group);
        await stopGroup();
        storage.set(SHARING_KEY, null);
        try {
          await backend.leaveGroup(group, next);
        } catch (error) {
          watch(group); // still a member: show the group again
          throw error;
        }
        forgetMembers();
        update({ groups: state.groups.filter((item) => item.code !== group) });
        if (next) open(next);
      }),
    renameGroup: () => update({ renaming: true, error: null }),
    cancelRename: () => update({ renaming: false, error: null }),
    saveGroupName: (input) =>
      run(async () => {
        const name = cleanName(input);
        await backend.setGroupName(state.group, name);
        const groups = state.groups.map((item) => (item.code === state.group ? { ...item, name } : item));
        update({ groupName: name, renaming: false, groups });
        feed?.membersChanged();
      }),
    editProfile: () => update({ editing: true, draft: state.profile, error: null }),
    cancelProfile: () => update({ editing: false, draft: null, error: null }),
    // Typing only updates the draft: re-rendering would move the caret.
    draftName(name) {
      state = { ...state, draft: { ...state.draft, name } };
    },
    pickPhoto: (file) =>
      run(async () => {
        const photo = await avatarFromFile(file);
        update({ draft: { ...state.draft, photo } });
      }),
    dropPhoto: () => update({ draft: { ...state.draft, photo: null } }),
    saveProfile: () =>
      run(async () => {
        const name = cleanName(state.draft.name);
        if (!name) throw new Error('no-name');
        const profile = state.draft.photo ? { name, photo: state.draft.photo } : { name };
        await backend.saveProfile(profile, codesOf());
        update({ profile: { name, photo: profile.photo ?? null }, editing: false, draft: null });
      }),
    askDelete: () => update({ deleting: true, error: null }),
    cancelDelete: () => update({ deleting: false, error: null }),
    deleteAccount: () =>
      run(async () => {
        const { user } = state;
        await stopGroup();
        try {
          await backend.deleteAccount();
        } catch (error) {
          await onUser(user).catch(() => null); // show what is really left
          throw error;
        }
        for (const key of [USED_KEY, SHARING_KEY, WITHDRAW_KEY]) storage.set(key, null);
        forgetMembers();
      }),
    share: (on) => (on ? startSharing() : stopSharing({ keepIntent: false })),
    invite: () =>
      run(async () => {
        const query = new URLSearchParams({ [RESORT_PARAM]: data.resort.id, grupo: state.group });
        const url = `${window.location.origin}${window.location.pathname}?${query}`;
        if (navigator.share) {
          const title = state.groupName ? `Únete a «${state.groupName}» en el mapa` : 'Únete a mi grupo en el mapa';
          await navigator.share({ title, url }).catch((error) => {
            if (error?.name !== 'AbortError') throw error;
          });
          return;
        }
        await navigator.clipboard.writeText(url);
        update({ copied: true });
        setTimeout(() => update({ copied: false }), COPIED_MS);
      }),
    flyTo(point) {
      view.flyToPoint(point.x, point.z);
      if (isMobile()) update({ open: false });
    },
  };

  meeting.subscribe((point) => update({ meeting: point }));

  store.subscribe((current, previous) => {
    if (!state.sharing) return;
    // GPS off, denied or outside the map: take the marker off the group's maps for now.
    if (!current.locating) stopSharing({ keepIntent: true });
    else if (current.me !== previous.me) publishIfDue(current.me);
  });

  /** What was left undone for lack of signal. */
  function catchUp() {
    if (unloaded) run(() => onUser(unloaded));
    else if (state.user) withdrawPending();
  }
  window.addEventListener('online', catchUp);

  // Keeps "hace 5 min" current and sends a heartbeat when the GPS is quiet.
  setInterval(() => {
    catchUp();
    if (state.phase !== 'inGroup') return;
    update({ tick: Date.now() });
    publishIfDue(store.get().me);
  }, TICK_MS);

  button.hidden = false;
  button.addEventListener('click', () => {
    update({ open: !state.open });
    if (state.open) onOpen();
    if (state.open) feed?.refresh();
    connect();
  });
  if (storage.get(USED_KEY) || invite) {
    connect();
    if (invite) update({ open: true });
  }

  return {
    /** Closes the sheet, e.g. when another panel takes its place. */
    close: () => state.open && update({ open: false }),
  };
}
