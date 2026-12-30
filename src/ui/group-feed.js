// What the group in use shows, kept up to date with questions while the app is in sight.
// Positions are asked for often; names and photos, which hardly change and weigh the most, are
// kept on the device and asked for now and then.
import { createPoller } from '../lib/poll.js';
import { readPositions } from '../lib/friends.js';
import { isOffline } from '../net/rest.js';
import { storage } from './storage.js';

const MEMBERS_KEY = 'amigos-miembros'; // {code, t, members, name} of the group in use
const POSITIONS_MS = 30 * 1000;
const POSITIONS_OPEN_MS = 12 * 1000; // with the panel open: people are looking for each other
const MEETING_MS = 60 * 1000;
const MEMBERS_MS = 10 * 60 * 1000;
const MEMBERS_OPEN_MS = 60 * 1000;
const STRANGER_MS = 30 * 1000; // someone unknown is sharing: ask who, but not on every turn

/** Forgets the people kept on this device. */
export const forgetMembers = () => storage.write(MEMBERS_KEY, null);

/**
 * @param {object} options
 * @param {string} options.code group
 * @param {string} options.resortId
 * @param {object} options.backend see net/friends-backend.js
 * @param {() => boolean} options.isPanelOpen
 * @param {{onName: Function, onMeeting: Function, onMembers: Function, onPositions: Function,
 *   onError: Function}} options.on raw values as stored
 */
export function createGroupFeed({ code, resortId, backend, isPanelOpen, on }) {
  let isStopped = false;
  let meetingAt = 0;
  let membersAt = 0;
  let membersVersion = 0; // grows when they change from here
  let known = new Set();

  const showMembers = (members, name) => {
    known = new Set(Object.keys(members ?? {}));
    on.onName(name);
    on.onMembers(members);
  };

  const saved = storage.read(MEMBERS_KEY);
  if (saved?.code === code) {
    membersAt = Number.isFinite(saved.t) ? saved.t : 0;
    showMembers(saved.members, saved.name);
  }

  async function askMeeting() {
    const askedAt = Date.now();
    if (askedAt - meetingAt < MEETING_MS) return;
    const spot = await backend.readMeeting(code, resortId);
    if (isStopped || meetingAt > askedAt) return; // changed here while the answer was coming
    meetingAt = askedAt;
    on.onMeeting(spot);
  }

  async function askMembers(positions) {
    const age = Date.now() - membersAt;
    const hasStranger = readPositions(positions).some(({ uid }) => !known.has(uid));
    const limit = hasStranger ? STRANGER_MS : isPanelOpen() ? MEMBERS_OPEN_MS : MEMBERS_MS;
    if (age >= 0 && age < limit) return;
    const version = membersVersion;
    const [members, name] = await Promise.all([backend.readMembers(code), backend.readGroupName(code)]);
    if (isStopped || version !== membersVersion) return;
    membersAt = Date.now();
    storage.write(MEMBERS_KEY, { code, t: membersAt, members, name });
    showMembers(members, name);
  }

  async function run() {
    try {
      const [positions] = await Promise.all([backend.readPositions(code), askMeeting()]);
      if (isStopped) return;
      await askMembers(positions);
      if (!isStopped) on.onPositions(positions);
    } catch (error) {
      // Without signal the last known positions stay, with their age; the next turn tries again.
      if (!isStopped && !isOffline(error)) on.onError(error);
    }
  }

  const poller = createPoller({
    run,
    delay: () => (isPanelOpen() ? POSITIONS_OPEN_MS : POSITIONS_MS),
    isActive: () => document.visibilityState === 'visible',
  });
  const onVisible = () => document.visibilityState === 'visible' && poller.refresh();
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onVisible);

  return {
    refresh: poller.refresh,
    /** The meeting point was just saved from here: an answer already on its way is out of date. */
    meetingSaved() {
      meetingAt = Date.now() + 1;
    },
    /** The name or the profile changed from here. */
    membersChanged() {
      membersVersion += 1;
      membersAt = 0;
      poller.refresh();
    },
    stop() {
      isStopped = true;
      poller.stop();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    },
  };
}
