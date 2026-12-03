// The group's usual meeting place: a feature of the map singled out by name (`meetingPoint` in the resort config).
import { normalizeText } from '../ui/dom.js';

const ARRIVED_M = 80;
const COLLECTIONS = { food: 'food', lift: 'lifts', piste: 'pistes' };

/**
 * Finds the meeting place. It is either a feature of the map singled out by name, returned
 * with its name spelled as configured (OpenStreetMap may have it wrong), or a bare point
 * given by coordinates for places the map has no feature for (then `kind` and `id` are null).
 * The original data is not modified.
 * @param {object} data map data
 * @param {{kind: string, match: string, name: string}|{name: string, lon: number, lat: number}|null} spec
 * @returns {{data: object, point: {kind: string|null, id: number|null, name: string, x: number, z: number}|null}}
 */
export function findMeetingPoint(data, spec) {
  if (spec && Number.isFinite(spec.lon) && Number.isFinite(spec.lat)) {
    const [x, z] = data.frame.fromLonLat(spec.lon, spec.lat).map(Math.round);
    return { data, point: { kind: null, id: null, name: spec.name, x, z } };
  }
  const collection = spec ? COLLECTIONS[spec.kind] : null;
  const items = collection ? data[collection] ?? [] : [];
  const needle = spec ? normalizeText(spec.match) : '';
  const found = items.find((item) => item.name && normalizeText(item.name).includes(needle));
  if (!found) return { data, point: null };
  const renamed = { ...found, name: spec.name };
  return {
    data: { ...data, [collection]: items.map((item) => (item === found ? renamed : item)) },
    point: { kind: spec.kind, id: found.id, name: spec.name, x: found.x, z: found.z },
  };
}

/** Whether a position in the local frame is at the meeting place. */
export function isAtMeetingPoint(point, position) {
  if (!point || !position) return false;
  return Math.hypot(position.x - point.x, position.z - point.z) <= ARRIVED_M;
}
