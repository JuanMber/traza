// Downloads the elevation grid (IGN España MDT05 via the IDEE WCS, served in
// Web Mercator as an ASCII grid) and stores it as Uint16 decimetres, one
// sample per terrain node.
import fs from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR, chunkGrid, fetchWithRetry } from '../../config.js';
import { DEM_UNITS_PER_METRE } from '../../../src/lib/heightmap.js';

const WCS = 'https://servicios.idee.es/wcs-inspire/mdt';
const COVERAGE = 'Elevacion4258_5';
const STRIP_ROWS = 256;
const MIN_VALID_M = -100;

/**
 * Parses an Esri ASCII grid ("ArcGrid"). Missing cells come back as NaN.
 * @returns {{ cols: number, rows: number, values: Float32Array }}
 */
export function parseAsciiGrid(text) {
  const lines = text.split(/\r?\n/);
  const header = {};
  let i = 0;
  for (; i < lines.length; i++) {
    const match = /^\s*([a-z_]+)\s+(\S+)\s*$/i.exec(lines[i]);
    if (!match) break;
    header[match[1].toLowerCase()] = Number(match[2]);
  }
  const cols = header.ncols;
  const rows = header.nrows;
  if (!Number.isInteger(cols) || !Number.isInteger(rows)) throw new Error('ASCII grid without ncols/nrows');
  const noData = header.nodata_value;
  const tokens = lines.slice(i).join(' ').trim().split(/\s+/);
  if (tokens.length !== cols * rows) {
    throw new Error(`ASCII grid has ${tokens.length} values, expected ${cols * rows}`);
  }
  const values = new Float32Array(cols * rows);
  for (let k = 0; k < tokens.length; k++) {
    const v = Number(tokens[k]);
    values[k] = v === noData ? Number.NaN : v;
  }
  return { cols, rows, values };
}

async function fetchStrip(grid, rowStart, rowCount) {
  const { extent, cols, rows } = grid;
  const cellX = (extent.maxX - extent.minX) / (cols - 1);
  const cellY = (extent.maxY - extent.minY) / (rows - 1);
  // Grid pixels are areas: pad half a cell so pixel centres land on grid nodes.
  const minX = extent.minX - cellX / 2;
  const maxX = extent.maxX + cellX / 2;
  const maxY = extent.maxY - rowStart * cellY + cellY / 2;
  const minY = maxY - rowCount * cellY;
  const params = new URLSearchParams({
    SERVICE: 'WCS',
    VERSION: '1.0.0',
    REQUEST: 'GetCoverage',
    COVERAGE,
    CRS: 'EPSG:3857',
    RESPONSE_CRS: 'EPSG:3857',
    BBOX: [minX, minY, maxX, maxY].join(','),
    WIDTH: String(cols),
    HEIGHT: String(rowCount),
    FORMAT: 'ArcGrid',
  });
  const strip = parseAsciiGrid(await fetchWithRetry(`${WCS}?${params}`, (res) => res.text()));
  if (strip.cols !== cols || strip.rows !== rowCount) {
    throw new Error(`DEM strip at row ${rowStart}: got ${strip.cols}x${strip.rows}`);
  }
  return strip.values;
}

/**
 * The service marks the cells it has no data for (beyond the border, the last row of some
 * requests) either with its no-data value or with exactly 0 m, which no mountain map contains.
 */
const hasData = (height) => Number.isFinite(height) && height >= MIN_VALID_M && height !== 0;

/**
 * Fills the cells without data (NaN) with the height of the nearest cell that has it, spreading
 * outwards one cell at a time. The IGN grid ends at the border, so a map that reaches France
 * would otherwise drop to sea level there.
 * @param {Float32Array} values row-major heights; not modified
 * @returns {{ values: Float32Array, filled: number }}
 */
export function fillMissing(values, cols, rows) {
  const out = Float32Array.from(values);
  let frontier = [];
  for (let i = 0; i < out.length; i++) if (!Number.isNaN(out[i])) frontier.push(i);
  if (frontier.length === 0) throw new Error('DEM without any valid sample');
  const filled = out.length - frontier.length;
  while (frontier.length > 0) {
    const next = [];
    for (const index of frontier) {
      const col = index % cols;
      const row = (index - col) / cols;
      const neighbours = [
        col > 0 ? index - 1 : -1,
        col < cols - 1 ? index + 1 : -1,
        row > 0 ? index - cols : -1,
        row < rows - 1 ? index + cols : -1,
      ];
      for (const neighbour of neighbours) {
        if (neighbour < 0 || !Number.isNaN(out[neighbour])) continue;
        out[neighbour] = out[index];
        next.push(neighbour);
      }
    }
    frontier = next;
  }
  return { values: out, filled };
}

export async function main() {
  const grid = chunkGrid();
  const raw = new Float32Array(grid.cols * grid.rows);
  for (let row = 0; row < grid.rows; row += STRIP_ROWS) {
    const count = Math.min(STRIP_ROWS, grid.rows - row);
    const strip = await fetchStrip(grid, row, count);
    for (let i = 0; i < strip.length; i++) {
      const h = strip[i];
      raw[row * grid.cols + i] = hasData(h) ? h : Number.NaN;
    }
    console.log(`DEM rows ${row}-${row + count - 1} of ${grid.rows}`);
  }
  const { values, filled } = fillMissing(raw, grid.cols, grid.rows);
  if (filled > 0) console.warn(`DEM: ${filled} samples without data took the height of their nearest neighbour`);
  const out = Uint16Array.from(values, (h) => Math.round(Math.max(0, h) * DEM_UNITS_PER_METRE));
  const min = values.reduce((low, h) => Math.min(low, h), Infinity);
  const max = values.reduce((high, h) => Math.max(high, h), -Infinity);
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(path.join(DATA_DIR, 'dem.bin'), Buffer.from(out.buffer));
  console.log(`DEM ${grid.cols}x${grid.rows}, ${min.toFixed(0)}-${max.toFixed(0)} m`);
}
