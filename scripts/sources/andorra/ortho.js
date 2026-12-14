// Downloads the orthophoto of the Govern d'Andorra (IDE Andorra, 2025 flight) through its WMS:
// one image per terrain chunk, already in Web Mercator.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { ORTHO_DIR, chunkGrid, fetchWithRetry } from '../../config.js';

const WMS = 'https://sig.govern.ad/server/services/IDE/ortofotos/MapServer/WMSServer';
/** Layer of the 2025 orthophoto in that service. */
const LAYER = '7';
const BASE_SIZE_PX = 512;
const DETAIL_SIZE_PX = 1024;
const CONCURRENCY = 3;
const JPEG_QUALITY = 82;

/** Web Mercator bounds of a chunk: the grid is a regular split of its extent, rows from the north. */
function chunkBounds({ extent, nx, ny }, chunk) {
  const width = (extent.maxX - extent.minX) / nx;
  const height = (extent.maxY - extent.minY) / ny;
  const minX = extent.minX + chunk.cx * width;
  const maxY = extent.maxY - chunk.cy * height;
  return [minX, maxY - height, minX + width, maxY];
}

function imageUrl(bounds, size) {
  const params = new URLSearchParams({
    SERVICE: 'WMS',
    VERSION: '1.3.0',
    REQUEST: 'GetMap',
    LAYERS: LAYER,
    STYLES: '',
    CRS: 'EPSG:3857',
    BBOX: bounds.join(','),
    WIDTH: String(size),
    HEIGHT: String(size),
    FORMAT: 'image/jpeg',
  });
  return `${WMS}?${params}`;
}

async function buildChunk(grid, chunk) {
  const file = path.join(ORTHO_DIR, `${chunk.cx}_${chunk.cy}.jpg`);
  try {
    await fs.access(file);
    return 'cached';
  } catch {
    // not downloaded yet
  }
  const size = chunk.detail ? DETAIL_SIZE_PX : BASE_SIZE_PX;
  const image = Buffer.from(await fetchWithRetry(imageUrl(chunkBounds(grid, chunk), size), (res) => res.arrayBuffer()));
  const partial = `${file}.part`;
  // sharp refuses anything that is not an image, such as a service error sent as text.
  await sharp(image).jpeg({ quality: JPEG_QUALITY, mozjpeg: true }).toFile(partial);
  // Rename only when complete, so an interrupted run never leaves a broken tile cached.
  await fs.rename(partial, file);
  return 'downloaded';
}

export async function main() {
  await fs.mkdir(ORTHO_DIR, { recursive: true });
  const grid = chunkGrid();
  const queue = [...grid.chunks];
  const total = queue.length;
  let done = 0;
  async function worker() {
    for (let chunk = queue.shift(); chunk; chunk = queue.shift()) {
      const status = await buildChunk(grid, chunk);
      done++;
      console.log(`ortho ${done}/${total} chunk ${chunk.cx}_${chunk.cy} ${status}`);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
}
