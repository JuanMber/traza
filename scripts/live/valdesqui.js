// Valdesquí publishes its report only as a web page ("Valdesquí hoy"): the lists of pistes and
// lifts are read from its markup and converted to the bulletin format of open-piste.
import { countOpen, decodeEntities, fetchText } from './http.js';
import { madridToIso } from './madrid-time.js';

const PAGE_URL = 'https://valdesqui.es/valdesqui-hoy/';
const SECTION_START = 'id="pistas-remontes"';
const LIFTS_START = 'data-title="Remontes abiertos"';
// One row: a colour badge, the name, and a tick (open) or a cross (closed).
const ROW = /<li>\s*<span class="badge[^"]*"><\/span>\s*<span[^>]*>([^<]+)<\/span>\s*<i class="fa fa-(check|times)\b/g;
const UPDATED = /Actualizado el\s+(\d{1,2})\/(\d{1,2})\/(\d{4}),\s*(\d{1,2}):(\d{2})\s*(?:([ap])\.?\s?m\b)?/i;
function rowsOf(html, extra) {
  return [...html.matchAll(ROW)].map(([, name, icon]) => ({
    name: decodeEntities(name),
    status: icon === 'check' ? 'open' : 'closed',
    ...extra,
  }));
}

function stampOf(html) {
  const match = UPDATED.exec(html);
  if (!match) return null;
  const [day, month, year, clockHour, minute] = match.slice(1, 6).map(Number);
  const half = match[6]?.toLowerCase();
  const hour = half ? (clockHour % 12) + (half === 'p' ? 12 : 0) : clockHour;
  return madridToIso({ year, month, day, hour, minute });
}

/**
 * @param {string} html the "Valdesquí hoy" page
 * @returns {object} a bulletin: lifts_updated_at, weather, lifts and pistes
 */
export function parsePage(html) {
  const start = html.indexOf(SECTION_START);
  const split = html.indexOf(LIFTS_START, start);
  if (start < 0 || split < 0) throw new Error('Valdesquí: la página ya no trae la lista de pistas y remontes');
  const pistes = rowsOf(html.slice(start, split), { activity_type: 'downhill' });
  const lifts = rowsOf(html.slice(split), {});
  if (pistes.length === 0 || lifts.length === 0) throw new Error('Valdesquí: lista de pistas o remontes vacía');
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

export async function fetchBulletin() {
  return parsePage(await fetchText(PAGE_URL));
}
