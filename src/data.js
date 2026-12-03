// Loads the static map data produced by the scripts in /scripts.
import { createHeightmap } from './lib/heightmap.js';
import { createLocalFrame } from './lib/mercator.js';

const DATA_URL = `${import.meta.env.BASE_URL}data/`;

/** Folder with the data of one resort, ending in a slash. */
export const resortDataUrl = (resortId) => `${DATA_URL}${resortId}/`;

async function fetchOk(base, file) {
  const res = await fetch(base + file);
  if (!res.ok) throw new Error(`No se pudo cargar ${file} (HTTP ${res.status})`);
  return res;
}

function assertMap(map) {
  const { meta } = map;
  const valid =
    meta &&
    Number.isInteger(meta.cols) &&
    Number.isInteger(meta.rows) &&
    Array.isArray(map.pistes) &&
    Array.isArray(map.lifts);
  if (!valid) throw new Error('map.json no tiene el formato esperado');
}

/**
 * @returns {Promise<{meta: object, pistes: object[], lifts: object[], peaks: object[],
 *   places: object[], heightmap: ReturnType<typeof createHeightmap>,
 *   frame: ReturnType<typeof createLocalFrame>, resort: object,
 *   orthoUrl: (cx: number, cy: number) => string}>}
 * @param {object} resort config from src/resorts
 */
export async function loadMapData(resort) {
  const base = resortDataUrl(resort.id);
  const [mapRes, demRes] = await Promise.all([fetchOk(base, 'map.json'), fetchOk(base, 'dem.bin')]);
  const map = await mapRes.json();
  assertMap(map);
  const frame = createLocalFrame(map.meta.extent);
  const heightmap = createHeightmap({
    cols: map.meta.cols,
    rows: map.meta.rows,
    width: frame.width,
    depth: frame.depth,
    data: new Uint16Array(await demRes.arrayBuffer()),
  });
  return { ...map, heightmap, frame, resort, orthoUrl: (cx, cy) => `${base}ortho/${cx}_${cy}.jpg` };
}
