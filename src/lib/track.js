// The day on skis, worked out from the GPS fixes alone: distance skied, metres dropped and top
// speed. Nothing is typed in by hand. Pure functions: the caller keeps and stores the day.

const MAX_ACCURACY_M = 30; // a vaguer fix says little about where the skier is
const MIN_STEP_M = 10; // shorter moves are the GPS wobbling around someone standing still
const MAX_GAP_S = 120; // after a longer silence the two points are not joined
const MAX_SPEED_MPS = 42; // about 150 km/h: anything faster is the GPS jumping
const MIN_SKI_MPS = 2; // slower than this is walking or queueing
const CLIMB_SLOPE = 0.03; // going up more than this is a lift…
const CLIMB_MIN_M = 2; // …when it is a real rise, not the terrain model wobbling
const MAX_REJECTS = 2; // after this many impossible jumps in a row, the last point was the wrong one
const TRACK_LIMIT = 8000; // positions kept for the GPX file: a long day fits
const KMH = 3.6;

/** @param {number} time milliseconds @returns {string} local calendar day, "2026-12-14" */
export function dateKey(time) {
  const date = new Date(time);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** @param {string} date as given by dateKey */
export function emptyDay(date) {
  return { date, skiMetres: 0, liftMetres: 0, dropMetres: 0, maxKmh: 0, last: null, rejects: 0, track: [], trackLimit: TRACK_LIMIT };
}

const isUsable = (fix) =>
  [fix.x, fix.z, fix.ele, fix.t].every(Number.isFinite) && (!Number.isFinite(fix.accuracy) || fix.accuracy <= MAX_ACCURACY_M);

const round = (value, digits) => Number(value.toFixed(digits));

function withPoint(day, fix) {
  const point = { x: fix.x, z: fix.z, ele: fix.ele, t: fix.t };
  if (day.track.length >= day.trackLimit) return { ...day, last: point, rejects: 0 };
  const entry = [round(fix.lon, 6), round(fix.lat, 6), Math.round(fix.ele), Math.round(fix.t / 1000)];
  return { ...day, last: point, rejects: 0, track: [...day.track, entry] };
}

/** What one step between two fixes adds to the day. */
function stepTotals(day, fix, metres, seconds) {
  const speed = metres / seconds;
  const rise = fix.ele - day.last.ele;
  const isClimbing = rise >= CLIMB_MIN_M && rise / metres > CLIMB_SLOPE;
  if (isClimbing) return { liftMetres: day.liftMetres + metres };
  if (speed < MIN_SKI_MPS) return {};
  // The speed the GPS measures is truer than an average between two points.
  const measured = Number.isFinite(fix.speed) && fix.speed > 0 && fix.speed <= MAX_SPEED_MPS ? fix.speed : speed;
  return {
    skiMetres: day.skiMetres + metres,
    dropMetres: day.dropMetres + Math.max(0, day.last.ele - fix.ele),
    maxKmh: Math.max(day.maxKmh, measured * KMH),
  };
}

/**
 * The day with one more GPS fix taken into account. Returns the same day when the fix adds nothing.
 * @param {object} day from emptyDay or a previous call
 * @param {{x: number, z: number, lon: number, lat: number, ele: number, t: number, accuracy?: number|null, speed?: number|null}} fix
 *   x and z in metres on the map, ele in metres, t in milliseconds, speed in metres per second
 */
export function addFix(day, fix) {
  if (!isUsable(fix)) return day;
  if (!day.last) return withPoint(day, fix);
  const seconds = (fix.t - day.last.t) / 1000;
  if (seconds <= 0) return day;
  if (seconds > MAX_GAP_S) return withPoint(day, fix);
  const metres = Math.hypot(fix.x - day.last.x, fix.z - day.last.z);
  if (metres < MIN_STEP_M) return day;
  if (metres / seconds > MAX_SPEED_MPS) {
    // One wild fix is skipped; several in a row mean the stored point was the wild one.
    return day.rejects + 1 >= MAX_REJECTS ? withPoint(day, fix) : { ...day, rejects: day.rejects + 1 };
  }
  return withPoint({ ...day, ...stepTotals(day, fix, metres, seconds) }, fix);
}

/** The day with its thread cut: the next fix starts a new stretch instead of joining the last one. */
export const breakTrack = (day) => (day.last ? { ...day, last: null, rejects: 0 } : day);

/**
 * A day read back from storage, or null when it is not one. Missing or damaged figures start at zero.
 * @param {unknown} saved
 */
export function restoreDay(saved) {
  if (!saved || typeof saved.date !== 'string' || !Array.isArray(saved.track)) return null;
  const blank = emptyDay(saved.date);
  const figure = (key) => (Number.isFinite(saved[key]) && saved[key] >= 0 ? saved[key] : blank[key]);
  return {
    ...blank,
    skiMetres: figure('skiMetres'),
    liftMetres: figure('liftMetres'),
    dropMetres: figure('dropMetres'),
    maxKmh: figure('maxKmh'),
    track: saved.track.filter((entry) => Array.isArray(entry) && entry.length === 4 && entry.every(Number.isFinite)),
  };
}

/** Rounded figures to show: kilometres with one decimal, the rest whole. */
export function daySummary(day) {
  return {
    km: round(day.skiMetres / 1000, 1),
    liftKm: round(day.liftMetres / 1000, 1),
    drop: Math.round(day.dropMetres),
    maxKmh: Math.round(day.maxKmh),
  };
}

const escapeXml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The day as a GPX file, the format Strava and most sports apps import.
 * @param {object} day @param {string} resortName
 */
export function toGpx(day, resortName) {
  const points = day.track.map(
    ([lon, lat, ele, seconds]) =>
      `<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"><ele>${ele}</ele><time>${new Date(seconds * 1000).toISOString()}</time></trkpt>`,
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Traza" xmlns="http://www.topografix.com/GPX/1/1">',
    `<trk><name>${escapeXml(`${resortName} · ${day.date}`)}</name><type>AlpineSki</type><trkseg>`,
    ...points,
    '</trkseg></trk>',
    '</gpx>',
    '',
  ].join('\n');
}
