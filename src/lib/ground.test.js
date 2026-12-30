import { describe, expect, test } from 'vitest';
import { groundHit } from './ground.js';

const flat = { sample: () => 1000, contains: (x, z) => Math.abs(x) <= 5000 && Math.abs(z) <= 5000 };
const down45 = [Math.SQRT1_2, -Math.SQRT1_2, 0];

describe('groundHit', () => {
  test('finds where the line of sight meets the ground', () => {
    const hit = groundHit(flat, [0, 3000, 0], down45);
    expect(hit.x).toBeCloseTo(2000, 0);
    expect(hit.z).toBeCloseTo(0, 0);
  });

  test('stops at the first ridge, not at the valley behind it', () => {
    const ridge = { ...flat, sample: (x) => (x > 800 && x < 1200 ? 2500 : 1000) };
    expect(groundHit(ridge, [0, 3000, 0], down45).x).toBeLessThan(1200);
  });

  test('the sky and the ground outside the map give nothing', () => {
    expect(groundHit(flat, [0, 3000, 0], [1, 0, 0])).toBeNull();
    expect(groundHit(flat, [4500, 3000, 0], down45)).toBeNull();
  });
});
