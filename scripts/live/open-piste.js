// Bulletins from open-piste (France, Switzerland, Italy, Andorra). Its format is the one the app
// reads, so the other sources are converted to it.
import { fetchText } from './http.js';

const BULLETIN_URL = 'https://open-piste.raed.dev/resorts/';
const ENTRY_FIELDS = ['name', 'status', 'opening_time', 'closing_time'];

const pick = (entry, fields) => Object.fromEntries(fields.map((field) => [field, entry?.[field] ?? null]));

/** Keeps only what the app reads, so the file stays small. */
export function trim(detail) {
  return {
    lifts_updated_at: detail.lifts_updated_at ?? null,
    weather: detail.weather ?? null,
    lifts: (Array.isArray(detail.lifts) ? detail.lifts : []).map((lift) => pick(lift, ENTRY_FIELDS)),
    pistes: (Array.isArray(detail.pistes) ? detail.pistes : []).map((piste) =>
      pick(piste, [...ENTRY_FIELDS, 'activity_type']),
    ),
  };
}

/** @param {{slug: string}} bulletin */
export async function fetchBulletin({ slug }) {
  return trim(JSON.parse(await fetchText(BULLETIN_URL + slug)));
}
