// Pure helpers for the runs a group marks as skied: reading them, the day's badges and its summary.
// A run is logged by hand from the card of a piste (see ui/card.js); nothing is tracked by GPS.

/** A slip of the finger must not fill the group's day: nobody skis more than this. */
export const MAX_RUNS_PER_DAY = 60;
// Lifts close around this time: until then the last run of the day is still up for grabs.
const LAST_RUN_HOUR = 17;

export const BADGES = {
  first: { label: 'Primera huella', emoji: '🥇', note: 'La primera bajada del día' },
  last: { label: 'Último en bajar', emoji: '🌙', note: 'La última bajada del día' },
};

const two = (value) => String(value).padStart(2, '0');

/** Local day as the database keys it: "2026-12-03". */
export function dayKey(now) {
  const date = new Date(now);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

const clockText = (t) => {
  const date = new Date(t);
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
};

/**
 * Runs as stored under groups/{code}/runs/{day}: { uid: { runId: {r, p, t} } }.
 * Written by other people, so every field is checked. Only the runs of one resort are kept:
 * a piste id means nothing on another map.
 * @returns {{uid: string, id: string, piste: number, t: number}[]} oldest first
 */
export function readRuns(raw, resortId) {
  return Object.entries(raw ?? {})
    .flatMap(([uid, byId]) =>
      Object.entries(byId && typeof byId === 'object' ? byId : {}).flatMap(([id, value]) => {
        if (!value || typeof value !== 'object') return [];
        const { r, p, t } = value;
        if (r !== resortId || !Number.isInteger(p) || !Number.isFinite(t)) return [];
        return [{ uid, id, piste: p, t }];
      }),
    )
    .sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));
}

/**
 * Who holds each badge. "Último en bajar" needs a second run (one run cannot open and close
 * the day) and stays provisional until the lifts close.
 * @param {{uid: string, t: number}[]} runs oldest first
 * @returns {{id: 'first'|'last', uid: string, t: number, provisional: boolean}[]}
 */
export function badgesOf(runs, now) {
  if (runs.length === 0) return [];
  const first = runs[0];
  const last = runs[runs.length - 1];
  const badges = [{ id: 'first', uid: first.uid, t: first.t, provisional: false }];
  if (runs.length === 1) return badges;
  const provisional = new Date(now).getHours() < LAST_RUN_HOUR;
  return [...badges, { id: 'last', uid: last.uid, t: last.t, provisional }];
}

const sum = (items, pick) => items.reduce((total, item) => total + pick(item), 0);

/**
 * The group's day: one row per member who logged a run, the one with most vertical first.
 * Runs on pistes this map does not have, or by people no longer in the group, are left out.
 * @param {object} options
 * @param {{uid: string, piste: number, t: number}[]} options.runs see readRuns
 * @param {{uid: string, name: string, photo: string|null}[]} options.members
 * @param {{id: number, drop: number, len: number}[]} options.pistes
 * @param {number} options.now
 */
export function daySummary({ runs, members, pistes, now }) {
  const pisteOf = new Map(pistes.map((piste) => [piste.id, piste]));
  const uids = new Set(members.map((member) => member.uid));
  const counted = runs.filter((run) => pisteOf.has(run.piste) && uids.has(run.uid));
  const badges = badgesOf(counted, now);
  const rows = members
    .map((member) => {
      const mine = counted.filter((run) => run.uid === member.uid).map((run) => pisteOf.get(run.piste));
      return {
        ...member,
        runs: mine.length,
        pistes: new Set(mine).size,
        drop: sum(mine, (piste) => piste.drop),
        len: sum(mine, (piste) => piste.len),
        badges: badges.filter((badge) => badge.uid === member.uid),
      };
    })
    .filter((row) => row.runs > 0)
    .sort((a, b) => b.drop - a.drop || a.name.localeCompare(b.name, 'es'));
  return { rows, badges, runs: counted.length };
}

const kilometres = (metres) => (metres / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 });

/** "4 bajadas · 1850 m de desnivel · 9,2 km" */
export function statsText({ runs, drop, len }) {
  return `${runs} ${runs === 1 ? 'bajada' : 'bajadas'} · ${Math.round(drop)} m de desnivel · ${kilometres(len)} km`;
}

/** "Último en bajar (por ahora)" while the lifts are still open. */
export const badgeText = (badge) => `${BADGES[badge.id].label}${badge.provisional ? ' (por ahora)' : ''}`;

/**
 * The day as plain text, to paste in a chat. It never carries the group's code: that is a key.
 * @param {object} options
 * @param {{rows: object[], badges: object[]}} options.summary see daySummary
 * @param {string|null} options.groupName
 * @param {string} options.resortName
 * @param {string} options.appName
 * @param {string} options.url address of the map, without the group
 * @param {number} options.now
 */
export function summaryText({ summary, groupName, resortName, appName, url, now }) {
  const nameOf = new Map(summary.rows.map((row) => [row.uid, row.name]));
  const date = new Date(now).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
  const awards = summary.badges.map(
    (badge) => `${BADGES[badge.id].emoji} ${badgeText(badge)}: ${nameOf.get(badge.uid)} (${clockText(badge.t)})`,
  );
  const lines = [
    `Resumen del día${groupName ? ` · ${groupName}` : ''}`,
    `${resortName} · ${date}`,
    '',
    ...awards,
    awards.length > 0 && '',
    ...summary.rows.map((row) => `${row.name}: ${statsText(row)}`),
    '',
    `Hecho con ${appName}: ${url}`,
  ];
  return lines.filter((line) => line !== false).join('\n');
}
