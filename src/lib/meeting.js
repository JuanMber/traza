// The meeting point someone has chosen for a resort: their own (kept on the device) or their
// group's (kept in the group). Nothing is chosen by default.
import { cleanName } from './friends.js';

const AT_MEETING_M = 80;

const isWithin = (value, limit) => Number.isFinite(value) && Math.abs(value) <= limit;

/**
 * A stored point. It comes from the device or from other members, so every field is checked.
 * @returns {{name: string, lon: number, lat: number}|null}
 */
export function readMeeting(raw) {
  const name = cleanName(raw?.name);
  if (!name || !isWithin(raw.lon, 180) || !isWithin(raw.lat, 90)) return null;
  return { name, lon: raw.lon, lat: raw.lat };
}

/** Adds the position on this map, or null when there is no point or it falls outside. */
export function placeMeeting(spot, { frame, heightmap }) {
  if (!spot) return null;
  const [x, z] = frame.fromLonLat(spot.lon, spot.lat);
  return heightmap.contains(x, z) ? { ...spot, x, z } : null;
}

/** The point to show: the group's takes the place of the personal one, so there is never more than one. */
export function meetingInUse({ own, group }) {
  if (group) return { ...group, shared: true };
  return own ? { ...own, shared: false } : null;
}

const endsOf = (line) => [
  { x: line[0], z: line[1] },
  { x: line.at(-2), z: line.at(-1) },
];

/**
 * Where to meet at a feature: a place is its own point, a piste is met at its top
 * and a lift at its bottom station.
 * @returns {{x: number, z: number}}
 */
export function spotOfFeature(feature, kind, heightmap) {
  if (kind !== 'piste' && kind !== 'lift') return { x: feature.x, z: feature.z };
  const ends = kind === 'piste' ? feature.lines.flatMap(endsOf) : endsOf(feature.line);
  const sign = kind === 'piste' ? 1 : -1;
  const rank = ({ x, z }) => sign * heightmap.sample(x, z);
  return ends.reduce((best, end) => (rank(end) > rank(best) ? end : best));
}

/** Whether a position on the map ({x, z} in metres) is at the meeting point. */
export function isAtMeetingPoint(point, position) {
  return Boolean(point) && Math.hypot(position.x - point.x, position.z - point.z) <= AT_MEETING_M;
}
