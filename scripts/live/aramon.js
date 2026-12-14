// The Aramón resorts (Formigal-Panticosa, Cerler, Valdelinares, Javalambre) publish their snow
// report as a web page, one per resort and all with the same markup. It is read from that markup
// and converted to the bulletin format of open-piste.
import { countOpen, decodeEntities, fetchText } from './http.js';
import { madridToIso } from './madrid-time.js';

const pageUrl = (slug) => `https://www.aramon.com/${encodeURIComponent(slug)}/partes/parteNieve`;
// One row, never reaching into the next one: an icon whose label tells a piste from a lift (TSD, TS, TQ, CT), the name and its state.
const ROW =
  /<div class="score-item">\s*<div class="icon-slope"[^>]*aria-label="([^"]*)"(?:(?!class="score-item")[\s\S])*?score-item__text">([^<]+)<\/span>\s*<div class="tag-legend tag-legend--(open|close|warning|process)\b/g;
const PISTE_LABEL = 'Tipo de pista';
// "warning" is a piste open in part: skiable, so it counts as open.
const STATUS = { open: 'open', warning: 'open', process: 'scheduled', close: 'closed' };
const ISSUED = /Emitido a las\s+(\d{1,2}):(\d{2})\s*h del\s+(\d{1,2}) de (\p{L}+) de (\d{4})/u;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
// The sectors come first; what follows (snow parks, car parks) uses the same rows but is not pistes.
const EXTRAS_START = 'id="specials-tracks"';

function stampOf(html) {
  const match = ISSUED.exec(html);
  if (!match) return null;
  const month = MONTHS.indexOf(match[4].toLowerCase()) + 1;
  if (month === 0) return null;
  const [hour, minute, day] = match.slice(1, 4).map(Number);
  return madridToIso({ year: Number(match[5]), month, day, hour, minute });
}

/**
 * @param {string} html a resort's "parte de nieve" page
 * @returns {object} a bulletin: lifts_updated_at, weather, lifts and pistes
 */
export function parsePage(html) {
  const end = html.indexOf(EXTRAS_START);
  const rows = [...(end < 0 ? html : html.slice(0, end)).matchAll(ROW)].map(([, label, name, state]) => ({
    isPiste: label === PISTE_LABEL,
    name: decodeEntities(name),
    status: STATUS[state],
  }));
  // A closed resort publishes the page with no lists at all.
  if (rows.length === 0) throw new Error('Aramón: el parte no trae pistas ni remontes (estación cerrada)');
  const pistes = rows.filter((row) => row.isPiste).map(({ name, status }) => ({ name, status, activity_type: 'downhill' }));
  const lifts = rows.filter((row) => !row.isPiste).map(({ name, status }) => ({ name, status }));
  if (pistes.length === 0 || lifts.length === 0) throw new Error('Aramón: falta la lista de pistas o la de remontes');
  const pisteCount = countOpen(pistes);
  const liftCount = countOpen(lifts);
  return {
    lifts_updated_at: stampOf(html),
    weather: {
      pistes_open: pisteCount.open,
      pistes_total: pisteCount.total,
      lifts_open: liftCount.open,
      lifts_total: liftCount.total,
    },
    lifts,
    pistes,
  };
}

/** @param {{slug: string}} bulletin the resort's name in the Aramón address */
export async function fetchBulletin({ slug }) {
  return parsePage(await fetchText(pageUrl(slug)));
}
