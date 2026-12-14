import { describe, expect, test } from 'vitest';
import { fillMissing, parseAsciiGrid } from './dem.js';

describe('parseAsciiGrid', () => {
  test('reads the header and the values row by row', () => {
    const text = 'ncols 3\r\nnrows 2\r\nxllcorner 0\r\nyllcorner 0\r\ndx 5\r\ndy 5\r\n 1.5 2 3\r\n 4 5 6.25\r\n';
    const grid = parseAsciiGrid(text);
    expect(grid.cols).toBe(3);
    expect(grid.rows).toBe(2);
    expect([...grid.values]).toEqual([1.5, 2, 3, 4, 5, 6.25]);
  });

  test('turns NODATA cells into NaN', () => {
    const grid = parseAsciiGrid('ncols 2\nnrows 1\nNODATA_value -9999\n-9999 1200\n');
    expect(Number.isNaN(grid.values[0])).toBe(true);
    expect(grid.values[1]).toBe(1200);
  });

  test('rejects a grid with the wrong number of values', () => {
    expect(() => parseAsciiGrid('ncols 2\nnrows 2\n1 2 3\n')).toThrow(/expected 4/);
  });
});

describe('fillMissing', () => {
  test('gives each empty cell the height of its nearest cell with data', () => {
    const N = Number.NaN;
    const values = Float32Array.from([N, N, 30, 10, N, N]);
    const result = fillMissing(values, 3, 2);
    expect([...result.values]).toEqual([10, 30, 30, 10, 10, 30]);
    expect(result.filled).toBe(4);
  });

  test('leaves a complete grid as it is and does not modify its input', () => {
    const values = Float32Array.from([1, Number.NaN, 3, 4]);
    const result = fillMissing(values, 2, 2);
    expect(Number.isNaN(values[1])).toBe(true);
    expect(fillMissing(Float32Array.from([1, 2, 3, 4]), 2, 2).filled).toBe(0);
    expect(result.values[1]).toBe(1);
  });

  test('refuses a grid with no data at all', () => {
    expect(() => fillMissing(Float32Array.from([Number.NaN]), 1, 1)).toThrow();
  });
});
