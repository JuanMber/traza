// Sierra Nevada's own snow report (the JSON its website reads), converted to the bulletin format
// of open-piste.
import { countOpen, fetchText } from './http.js';
import { madridToIso } from './madrid-time.js';

const REPORT_URL = 'https://umb.sierranevada.es/umbraco/api/parte/previsiones?culture=es';
const TODAY = 'Hoy';
// Report value → bulletin status. Anything else the site shows as open.
const STATUS = { false: 'closed', cerrado: 'closed', prevision: 'scheduled' };
/** Zones that are not downhill pistes: cross-country and ski-touring circuits. */
const NORDIC_ZONE = /fondo/i;

// The report shortens some names; the map has them in full.
const ABBREVIATIONS = [
  [/\bFdez\b\.?/g, 'Fernández'],
  [/\bVte\b\.?/g, 'Variante'],
];
const nameOf = (node) => ABBREVIATIONS.reduce((name, [short, full]) => name.replace(short, full), node['@nombre'].trim());

/** Null when the report gives no state: unknown is never shown as open. */
const statusOf = (value) => (typeof value === 'string' && value.trim() ? (STATUS[value.trim().toLowerCase()] ?? 'open') : null);
const hasStatus = (entry) => entry.status !== null;
const listOf = (value) => (Array.isArray(value) ? value : value ? [value] : []);
/** Children of a report node that are named entries (attributes start with "@"). */
const namedChildren = (node) => Object.values(node ?? {}).filter((child) => typeof child?.['@nombre'] === 'string');

function stampOf(general) {
  const date = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(general?.fecha ?? '');
  const time = /^(\d{1,2}):(\d{2})/.exec(general?.hora ?? '');
  if (!date || !time) return null;
  const [day, month, year, hour, minute] = [...date.slice(1), ...time.slice(1)].map(Number);
  return madridToIso({ year, month, day, hour, minute });
}

/** A piste and its numbered stretches ("Aguila", "Aguila 1"…), each with its own state. */
function pisteEntries(piste, activity) {
  const entry = (node, status) => ({ name: nameOf(node), status: statusOf(status), activity_type: activity });
  const stretches = namedChildren(piste).map((stretch) => entry(stretch, stretch['#text']));
  const main = entry(piste, piste['@estado'] ?? piste['#text']);
  return { main: hasStatus(main) ? main : null, all: [main, ...stretches].filter(hasStatus) };
}

const depthOf = (value) => (/^\d+$/.test(String(value ?? '').trim()) ? Number(value) : null);

/**
 * @param {object} report the parsed answer of the website's report service
 * @returns {object} a bulletin: lifts_updated_at, weather, lifts and pistes
 */
export function parseReport(report) {
  const today = listOf(report?.Partes).find((part) => part?.Name === TODAY)?.Parte ?? {};
  const body = Object.entries(today).find(([key]) => key.startsWith('partenieve'))?.[1];
  if (!body?.remontes || !body?.pistas) throw new Error('Sierra Nevada: el parte no trae remontes o pistas');
  const lifts = namedChildren(body.remontes)
    .map((lift) => ({ name: nameOf(lift), status: statusOf(lift['#text']) }))
    .filter(hasStatus);
  const zones = listOf(body.pistas.paginas?.pagina).flatMap((page) => listOf(page?.zona));
  const mainPistes = [];
  const pistes = zones.flatMap((zone) => {
    const activity = NORDIC_ZONE.test(zone['@nombre'] ?? '') ? 'nordic' : 'downhill';
    return namedChildren(zone).flatMap((piste) => {
      const entries = pisteEntries(piste, activity);
      if (activity === 'downhill' && entries.main) mainPistes.push(entries.main);
      return entries.all;
    });
  });
  if (lifts.length === 0 || pistes.length === 0) throw new Error('Sierra Nevada: parte vacío');
  const pisteCount = countOpen(mainPistes);
  const liftCount = countOpen(lifts);
  return {
    lifts_updated_at: stampOf(body.general),
    weather: {
      pistes_open: pisteCount.open,
      pistes_total: pisteCount.total,
      lifts_open: liftCount.open,
      lifts_total: liftCount.total,
      base_snow_depth_cm: depthOf(body.nieve?.espesorminimo),
      summit_snow_depth_cm: depthOf(body.nieve?.espesormaximo),
    },
    lifts,
    pistes,
  };
}

export async function fetchBulletin() {
  return parseReport(JSON.parse(await fetchText(REPORT_URL)));
}
