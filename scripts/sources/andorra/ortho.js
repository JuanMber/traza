// Downloads the Sentinel-2 cloudless mosaic of 2016 by EOX (CC BY 4.0) and stitches one JPEG per
// terrain chunk. Andorra's own orthophoto is sharper but not open: its legal notice allows
// private use only. No national provider of the neighbours covers the country.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { BASE_ORTHO_ZOOM, CHUNK_ZOOM, ORTHO_DIR, chunkGrid, fetchWithRetry } from '../../config.js';

/** The 2016 layer: the later ones are not open (CC BY-NC-SA). */
const TILES = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g';
// The mosaic is about 10 m per pixel: deeper zooms only enlarge it, so every chunk uses the base one.
const ZOOM = BASE_ORTHO_ZOOM;
const TILE_SIZE = 256;
const CONCURRENCY = 4;
const JPEG_QUALITY = 82;

/** Row before column, as the service orders them. */
const tileUrl = (z, x, y) => `${TILES}/${z}/${y}/${x}.jpg`;

async function buildChunk(chunk) {
  const file = path.join(ORTHO_DIR, `${chunk.cx}_${chunk.cy}.jpg`);
  try {
    await fs.access(file);
    return 'cached';
  } catch {
    // not downloaded yet
  }
  const span = 2 ** (ZOOM - CHUNK_ZOOM);
  const composites = [];
  for (let dy = 0; dy < span; dy++) {
    for (let dx = 0; dx < span; dx++) {
      const url = tileUrl(ZOOM, chunk.tx * span + dx, chunk.ty * span + dy);
      composites.push({
        input: Buffer.from(await fetchWithRetry(url, (res) => res.arrayBuffer())),
        left: dx * TILE_SIZE,
        top: dy * TILE_SIZE,
      });
    }
  }
  const size = span * TILE_SIZE;
  const partial = `${file}.part`;
  await sharp({ create: { width: size, height: size, channels: 3, background: '#808080' } })
    .composite(composites)
    .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
    .toFile(partial);
  // Rename only when complete, so an interrupted run never leaves a broken tile cached.
  await fs.rename(partial, file);
  return 'downloaded';
}

export async function main() {
  await fs.mkdir(ORTHO_DIR, { recursive: true });
  const queue = [...chunkGrid().chunks];
  const total = queue.length;
  let done = 0;
  async function worker() {
    for (let chunk = queue.shift(); chunk; chunk = queue.shift()) {
      const status = await buildChunk(chunk);
      done++;
      console.log(`ortho ${done}/${total} chunk ${chunk.cx}_${chunk.cy} ${status}`);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
}
