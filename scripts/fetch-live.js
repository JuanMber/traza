// Downloads the resort bulletins into public/data/<resort>/live.json.
// The sources do not answer browsers on other sites, so the published site cannot call them
// directly: the Pages workflow runs this on a schedule and ships the result with the site.
import fs from 'node:fs/promises';
import path from 'node:path';
import { RESORTS } from '../src/resorts/index.js';
import * as aramon from './live/aramon.js';
import * as grandvaliraResorts from './live/grandvalira-resorts.js';
import * as openPiste from './live/open-piste.js';
import * as sierraNevada from './live/sierra-nevada.js';
import * as valdesqui from './live/valdesqui.js';

/** Readers by the `source` of a bulletin in the resort file; open-piste when it names none. */
const SOURCES = {
  'open-piste': openPiste,
  aramon,
  'grandvalira-resorts': grandvaliraResorts,
  'sierra-nevada': sierraNevada,
  valdesqui,
};
const DEFAULT_SOURCE = 'open-piste';

function fetchBulletin(bulletin) {
  const source = SOURCES[bulletin.source ?? DEFAULT_SOURCE];
  if (!source) return Promise.reject(new Error(`${bulletin.slug}: fuente de partes desconocida «${bulletin.source}»`));
  return source.fetchBulletin(bulletin).catch((error) => {
    throw new Error(`${bulletin.slug}: ${error.message}`);
  });
}

/** Writes the bulletins of one resort; false when none could be downloaded. */
async function fetchResort(resort) {
  const results = await Promise.allSettled(resort.liveResorts.map(fetchBulletin));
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
