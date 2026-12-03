// The resorts this app knows. Adding one means: a config file here, its webcams in
// scripts/webcams/<id>.json and its data in public/data/<id>/ (npm run data -- <id>).
import baqueira from './baqueira.js';
import troisVallees from './3-vallees.js';

/** Working name of the app, shown on the start screen and in the page title. */
export const APP_NAME = 'Pistas 3D';

/** Query parameter that carries the resort: ?estacion=baqueira */
export const RESORT_PARAM = 'estacion';

export const RESORTS = [troisVallees, baqueira];

/** @returns {object|null} the resort config, or null when the id is unknown */
export const resortById = (id) => RESORTS.find((resort) => resort.id === id) ?? null;

/**
 * Resort named in a query string, or null (the start screen is shown then).
 * Group invites issued before the apps were merged carry only ?grupo=CODE: they open
 * the resort that has the friends feature, so the invite is not lost.
 */
export function resortFromUrl(search) {
  const params = new URLSearchParams(search);
  if (params.has(RESORT_PARAM)) return resortById(params.get(RESORT_PARAM));
  return params.has('grupo') ? (RESORTS.find((resort) => resort.features.friends) ?? null) : null;
}

/** True when the query string names a resort this app does not have. */
export const isUnknownResort = (search) =>
  new URLSearchParams(search).has(RESORT_PARAM) && resortFromUrl(search) === null;

/** Relative link that opens a resort. */
export const resortHref = (id) => `?${RESORT_PARAM}=${encodeURIComponent(id)}`;
