// Pure helpers that turn resort bulletins (open-piste) into a status per piste and lift.

const MAX_AGE_MS = 30 * 60 * 60 * 1000;
const NEAR_CAM_MAX_M = 1200;

// Bulletin status → the four states the app shows.
const RAW_STATUS = {
  open: 'open',
  scheduled: 'scheduled',
  delayed: 'scheduled',
  on_hold: 'hold',
  closed: 'closed',
  out_of_period: 'closed',
};
const RANK = ['closed', 'hold', 'scheduled', 'open'];
const LABELS = {
  open: ['Abierta', 'Abierto'],
  scheduled: ['Prevista', 'Previsto'],
  hold: ['En espera', 'En espera'],
  closed: ['Cerrada', 'Cerrado'],
};
// Words that say what kind of lift it is, in French, Spanish and Catalan, with the abbreviations of the bulletins.
const LIFT_WORDS =
  /^(funitel|telecabine|telepherique|telesiege|teleski|tapis|telecabina|telesilla|telecadira|telesqui|telecuerda|alfombra( doble| magica)?|cinta|tc|tsd|ts|tk|tq|tph)( (de la|des|du|de|d))? /;
// Articles and prepositions that one source writes and another drops: "Cuesta de las Artesillas".
const FILLER_WORDS = new Set(['a', 'de', 'del', 'dels', 'el', 'els', 'l', 'la', 'las', 'los']);
const ROMAN = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8' };

/** "cuesta de las artesillas ii" → "cuesta artesillas 2". The first word is never a numeral. */
function essentialWords(plain) {
  // A last word is never filler: "Loze A" and "Loze" are two lifts.
  const all = plain.split(' ');
  const words = all.filter((word, index) => index === all.length - 1 || !FILLER_WORDS.has(word));
  return words.map((word, index) => (index > 0 ? (ROMAN[word] ?? word) : word)).join(' ');
}

/** Comparable form of a piste or lift name: "Tapis des Marmottons." → "marmottons". */
export function liveName(name) {
  const plain = String(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return essentialWords(plain.replace(/\bboulevard\b/g, 'bd').replace(LIFT_WORDS, ''));
}

// A code some maps and bulletins put before the name of a lift: its kind and seats ("TSD6", "TC10").
const LIFT_CODE = /^\s*t[a-z]{1,3}\d+\s+/i;

/** Name without that code: "TC8 Canillo" → "canillo". Several lifts may share it ("TC10 Tarter", "TSD4 Tarter"). */
export const looseName = (name) => liveName(String(name).replace(LIFT_CODE, ''));

/** @param {string} status @param {string} kind 'piste' | 'lift' */
export const statusLabel = (status, kind) => LABELS[status]?.[kind === 'piste' ? 0 : 1] ?? 'Sin dato';

const clockOf = (value) => (typeof value === 'string' && /^\d{2}:\d{2}$/.test(value) ? value : null);

/** The bulletin entries that can be shown, each with its comparable name. */
function usableEntries(entries) {
  return (Array.isArray(entries) ? entries : [])
    .filter((entry) => typeof entry?.name === 'string' && Object.hasOwn(RAW_STATUS, entry.status))
    .map((entry) => ({
      key: liveName(entry.name),
      written: entry.name.trim().toLowerCase(),
      loose: looseName(entry.name),
      state: { status: RAW_STATUS[entry.status], opens: clockOf(entry.opening_time), closes: clockOf(entry.closing_time) },
    }))
    .filter((entry) => entry.key);
}

/** How many names, as written, share each loose name. */
function looseCounts(pairs) {
  const names = new Map();
  for (const [loose, written] of pairs) names.set(loose, (names.get(loose) ?? new Set()).add(written));
  return new Map([...names].map(([loose, keys]) => [loose, keys.size]));
}

/**
 * Looks a map name up in a bulletin: by its full comparable name (repeated names keep the most
 * open state) and, failing that, without the lift code, but only when that leaves no doubt on
 * either side: two lifts that differ just in their code never share a state.
 * @returns {(name: string) => object|undefined}
 */
function entryFinder(entries, items) {
  const usable = usableEntries(entries);
  const exact = new Map();
  for (const { key, state } of usable) {
    const known = exact.get(key);
    if (!known || RANK.indexOf(known.status) < RANK.indexOf(state.status)) exact.set(key, state);
  }
  const inBulletin = looseCounts(usable.map((entry) => [entry.loose, entry.written]));
  const inMap = looseCounts(items.filter((item) => item.name).map((item) => [looseName(item.name), item.name.trim().toLowerCase()]));
  const loose = new Map(usable.filter((entry) => inBulletin.get(entry.loose) === 1).map((entry) => [entry.loose, entry.state]));
  return (name) => {
    const found = exact.get(liveName(name));
    if (found) return found;
    const key = looseName(name);
    return inMap.get(key) === 1 ? loose.get(key) : undefined;
  };
}

/**
 * Status of every piste and lift whose name appears in the bulletin of its zone.
 * Features with no match are simply absent: unknown is never shown as closed.
 * @param {Array<{zones: string[], detail: object}>} bulletins
 * @param {{pistes: object[], lifts: object[]}} data
 * @returns {Record<string, {status: string, opens: string|null, closes: string|null}>}
 */
export function matchStatuses(bulletins, { pistes, lifts }) {
  const found = [];
  const taken = new Set();
  for (const { zones, detail } of bulletins) {
    const downhill = (Array.isArray(detail?.pistes) ? detail.pistes : []).filter(
      (piste) => piste?.activity_type === 'downhill',
    );
    const sources = [
      ['piste', pistes, downhill],
      ['lift', lifts, detail?.lifts],
    ];
    for (const [kind, items, entries] of sources) {
      const inZones = items.filter((item) => zones.includes(item.zone));
      const find = entryFinder(entries, inZones);
      for (const item of inZones) {
        const key = `${kind}:${item.id}`;
        if (!item.name || taken.has(key)) continue;
        const entry = find(item.name);
        if (!entry) continue;
        taken.add(key);
        found.push([key, entry]);
      }
    }
  }
  return Object.fromEntries(found);
}

/** Totals and snow figures across bulletins. */
export function summarize(bulletins) {
  const blocks = bulletins.map((bulletin) => bulletin.detail?.weather).filter(Boolean);
  const sum = (field) => blocks.reduce((total, block) => total + (Number.isFinite(block[field]) ? block[field] : 0), 0);
  const first = (field) => blocks.map((block) => block[field]).find(Number.isFinite) ?? null;
  const risks = blocks.map((block) => block.avalanche_risk).filter(Number.isFinite);
  return {
    pistesOpen: sum('pistes_open'),
    pistesTotal: sum('pistes_total'),
    liftsOpen: sum('lifts_open'),
    liftsTotal: sum('lifts_total'),
    snowBase: first('base_snow_depth_cm'),
    snowTop: first('summit_snow_depth_cm'),
    freshSnow: first('summit_fresh_snow_cm'),
    avalanche: risks.length > 0 ? Math.max(...risks) : null,
  };
}

/**
 * Live state for the app, or null when no bulletin is recent enough to trust.
 * Each bulletin is judged on its own age: a stale resort never rides on a fresh one.
 * @param {Array<{zones: string[], counted: boolean, detail: object}>} bulletins
 * @param {number} now epoch ms
 */
export function buildLive(bulletins, data, now) {
  const stampOf = (bulletin) => Date.parse(bulletin.detail?.lifts_updated_at);
  const fresh = bulletins.filter((bulletin) => now - stampOf(bulletin) <= MAX_AGE_MS);
  if (fresh.length === 0) return null;
  return {
    statuses: matchStatuses(fresh, data),
    summary: summarize(fresh.filter((bulletin) => bulletin.counted)),
    updatedAt: Math.max(...fresh.map(stampOf)),
  };
}

/** Keys ("piste:12") of everything the bulletin gives as closed. */
export function closedKeys(live) {
  const entries = Object.entries(live?.statuses ?? {});
  return new Set(entries.filter(([, entry]) => entry.status === 'closed').map(([key]) => key));
}

/** "hoy 15:01", "ayer 15:01" or "30 nov 15:01", in the device's time zone. */
export function formatUpdated(timestamp, now) {
  const date = new Date(timestamp);
  const time = date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const dayOf = (value) => new Date(value).setHours(0, 0, 0, 0);
  const days = Math.round((dayOf(now) - dayOf(timestamp)) / 86400000);
  if (days === 0) return `hoy ${time}`;
  if (days === 1) return `ayer ${time}`;
  return `${date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} ${time}`;
}

/** Webcam closest to either end of a lift, to look at the queue. Null if none is near. */
export function nearestCam(lift, cams) {
  const line = lift.line ?? [];
  if (line.length < 4) return null;
  const ends = [
    [line[0], line[1]],
    [line[line.length - 2], line[line.length - 1]],
  ];
  const distanceTo = (cam) => Math.min(...ends.map(([x, z]) => Math.hypot(cam.x - x, cam.z - z)));
  const ranked = cams.map((cam) => ({ cam, distance: distanceTo(cam) })).sort((a, b) => a.distance - b.distance);
  return ranked.length > 0 && ranked[0].distance <= NEAR_CAM_MAX_M ? ranked[0].cam : null;
}
