// Downloads the resort bulletins (open-piste) into public/data/<resort>/live.json.
// The service only answers browsers on localhost, so the published site cannot call it directly:
// the Pages workflow runs this on a schedule and ships the result with the site.
import fs from 'node:fs/promises';
import path from 'node:path';
import { RESORTS } from '../src/resorts/index.js';

const BULLETIN_URL = 'https://open-piste.raed.dev/resorts/';
const TIMEOUT_MS = 20000;

const pick = (entry, fields) => Object.fromEntries(fields.map((field) => [field, entry?.[field] ?? null]));
const ENTRY_FIELDS = ['name', 'status', 'opening_time', 'closing_time'];

/** Keeps only what the app reads, so the file stays small. */
function trim(detail) {
  return {
    lifts_updated_at: detail.lifts_updated_at ?? null,
    weather: detail.weather ?? null,
    lifts: (Array.isArray(detail.lifts) ? detail.lifts : []).map((lift) => pick(lift, ENTRY_FIELDS)),
    pistes: (Array.isArray(detail.pistes) ? detail.pistes : []).map((piste) =>
      pick(piste, [...ENTRY_FIELDS, 'activity_type']),
    ),
  };
}

async function fetchBulletin(slug) {
  const response = await fetch(BULLETIN_URL + slug, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${slug}: HTTP ${response.status}`);
  return trim(await response.json());
}

/** Writes the bulletins of one resort; false when none could be downloaded. */
async function fetchResort(resort) {
  const results = await Promise.allSettled(resort.liveResorts.map((bulletin) => fetchBulletin(bulletin.slug)));
  const loaded = resort.liveResorts
    .map((bulletin, index) => [bulletin.slug, results[index]])
    .filter(([, result]) => result.status === 'fulfilled');
  for (const result of results) if (result.status === 'rejected') console.warn(`Aviso: ${result.reason.message}`);
  if (loaded.length === 0) return false;
  const file = path.join('public', 'data', resort.id, 'live.json');
  const resorts = Object.fromEntries(loaded.map(([slug, result]) => [slug, result.value]));
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify({ fetchedAt: new Date().toISOString(), resorts }));
  console.info(`${resort.name}: ${loaded.length} de ${resort.liveResorts.length} partes → ${file}`);
  return true;
}

const withBulletins = RESORTS.filter((resort) => resort.liveResorts.length > 0);
const done = [];
for (const resort of withBulletins) done.push(await fetchResort(resort));
// One resort without bulletins must not hold back the others: fail only when nothing was downloaded.
if (done.length > 0 && !done.includes(true)) {
  console.error('No se pudo descargar ningún parte.');
  process.exit(1);
}
