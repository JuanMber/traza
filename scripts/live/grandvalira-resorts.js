// Grandvalira, Pal Arinsal and Ordino Arcalís share one website platform: each publishes a
// "state of the pistes" page with the same markup, which is read here and converted to the
// bulletin format of open-piste.
import { countOpen, decodeEntities, fetchText } from './http.js';
import { madridToIso } from './madrid-time.js';

// The sectors come one per <details>; what precedes them are totals with the same badges.
const SECTORS_START = '<details';
// One item: its name and, after an optional beginners' mark, a label "<kind> - <state>".
const ITEM =
  /<span class="badge__label">([^<]+)<\/span>\s*(?:<span class="badge__debutant[^>]*>\s*<\/span>\s*)?<span class="badge__icon[^>]*aria-label="([^"]+) - ([^"]+)"/g;
const PISTE_KIND = /^pista /i;
// Chairlifts, drag lifts, gondolas, cable cars, carpets and rope tows; anything else is not a lift.
const LIFT_KIND = /^(tele|tapiz|cinta|funi)/i;
const STATUS = {
  abierto: 'open',
  habilitado: 'open',
  // Open in part, or open to those with special equipment: skiable, so it counts as open.
  'parcialmente abierto': 'open',
  'parcialmente habilitado': 'open',
  'equipos especiales': 'open',
  'previsión de apertura': 'scheduled',
  cerrado: 'closed',
  'en mantenimiento': 'closed',
};
// "Última actualización: Lun, 14/12/2026 - 08:45", in Andorran time, which is Madrid's.
const UPDATED = /ltima actualizaci[^:<]*:\s*[^,<]*,\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*-\s*(\d{1,2}):(\d{2})/;
const SNOW = /Espesores de nieve[\s\S]{0,400}?class="value">\s*(\d+)\s*cm[\s\S]{0,300}?class="value">\s*(\d+)\s*cm/;

function stampOf(html) {
  const match = UPDATED.exec(html);
  if (!match) return null;
  const [day, month, year, hour, minute] = match.slice(1).map(Number);
  return madridToIso({ year, month, day, hour, minute });
}

function snowOf(html) {
  const match = SNOW.exec(html);
  return match ? { base_snow_depth_cm: Number(match[1]), summit_snow_depth_cm: Number(match[2]) } : {};
}

/**
 * @param {string} html a resort's "estado de pistas" page
 * @returns {object} a bulletin: lifts_updated_at, weather, lifts and pistes
 */
export function parsePage(html) {
  const start = html.indexOf(SECTORS_START);
  if (start < 0) throw new Error('Grandvalira Resorts: la página ya no trae los sectores');
  // The icons are inline drawings, most of the page and in the way of the pattern.
  const sectors = html.slice(start).replace(/<svg[\s\S]*?<\/svg>/g, '');
  const items = [...sectors.matchAll(ITEM)]
    .filter(([, , kind]) => PISTE_KIND.test(kind) || LIFT_KIND.test(kind))
    .map(([, name, kind, state]) => ({
      isPiste: PISTE_KIND.test(kind),
      name: decodeEntities(name),
      // A state the reader does not know is left out: unknown is never shown as open or closed.
      status: STATUS[decodeEntities(state).toLowerCase()] ?? null,
    }))
    .filter((item) => item.status !== null);
  const pistes = items.filter((item) => item.isPiste).map(({ name, status }) => ({ name, status, activity_type: 'downhill' }));
  const lifts = items.filter((item) => !item.isPiste).map(({ name, status }) => ({ name, status }));
  if (pistes.length === 0 || lifts.length === 0) throw new Error('Grandvalira Resorts: falta la lista de pistas o la de remontes');
  const pisteCount = countOpen(pistes);
  const liftCount = countOpen(lifts);
  return {
    lifts_updated_at: stampOf(html),
    weather: {
      pistes_open: pisteCount.open,
      pistes_total: pisteCount.total,
      lifts_open: liftCount.open,
      lifts_total: liftCount.total,
      ...snowOf(html),
    },
    lifts,
    pistes,
  };
}

/** @param {{url: string}} bulletin the address of the resort's page, from its resort file */
export async function fetchBulletin({ url }) {
  if (typeof url !== 'string' || !url.startsWith('https://')) throw new Error('falta la dirección (https) de la página de estado');
  return parsePage(await fetchText(url));
}
