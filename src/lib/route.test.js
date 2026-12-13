import { describe, expect, test } from 'vitest';
import { buildRouteGraph, findRoute } from './route.js';

// A small valley. The ground drops 1 m for every 2 m towards +z, so "down" is +z.
//   piste 0 "Alta" (blue):  (0,0) -> (0,1000)
//   piste 1 "Baja" (red):   (0,1000) -> (0,2000)
//   piste 2 "Negra" (black): (0,0) -> (300,1000) -> (0,2000), a slower way to the bottom
//   lift 0 chair:   (20,2000) -> (20,0), from the bottom back to the top
//   lift 1 gondola: (600,2000) -> (600,1000), far from every piste except by its stations
const elevationAt = (x, z) => 3000 - z / 2;
const PISTES = [
  { id: 0, name: 'Alta', diff: 'blue', lines: [[0, 0, 0, 1000]] },
  { id: 1, name: 'Baja', diff: 'red', lines: [[0, 1000, 0, 2000]] },
  { id: 2, name: 'Negra', diff: 'black', lines: [[0, 0, 300, 1000, 0, 2000]] },
];
const LIFTS = [
  { id: 0, name: 'Silla', type: 'chair_lift', minutes: 6, line: [20, 2000, 20, 0] },
  { id: 1, name: 'Cabina', type: 'gondola', minutes: null, line: [600, 2000, 600, 1000] },
];
const graph = buildRouteGraph({ pistes: PISTES, lifts: LIFTS }, elevationAt);
const route = (request) => findRoute(graph, request, PISTES);
const stepsOf = (found) => found.legs.filter((leg) => leg.kind !== 'walk').map((leg) => `${leg.kind}:${leg.id}`);

describe('findRoute', () => {
  test('chains pistes downhill and merges each piste into one leg', () => {
    const found = route({ from: { kind: 'piste', id: 0 }, to: { x: 0, z: 1990 } });
    expect(stepsOf(found)).toEqual(['piste:0', 'piste:1']);
    expect(found.legs.find((leg) => leg.id === 0).metres).toBeCloseTo(1000, 0);
  });

  test('takes a lift to get back up, never a piste uphill', () => {
    const found = route({ from: { x: 0, z: 1990 }, to: { kind: 'piste', id: 0 } });
    expect(stepsOf(found)).toEqual(['lift:0']);
    // 6 minutes on the chair plus the wait.
    expect(found.seconds).toBeGreaterThan(6 * 60);
  });

  test('avoids what the bulletin gives as closed', () => {
    const found = route({ from: { kind: 'piste', id: 0 }, to: { x: 0, z: 1990 }, closed: new Set(['piste:1']) });
    expect(stepsOf(found)).toEqual(['piste:2']);
  });

  test('returns null when everything that leads there is closed', () => {
    const closed = new Set(['lift:0']);
    expect(route({ from: { x: 0, z: 1990 }, to: { kind: 'piste', id: 0 }, closed })).toBeNull();
  });

  test('respects the hardest piste the skier accepts', () => {
    const request = { from: { kind: 'piste', id: 0 }, to: { x: 0, z: 1990 }, closed: new Set(['piste:1']) };
    expect(route({ ...request, maxDiff: 'red' })).toBeNull();
    expect(stepsOf(route({ ...request, maxDiff: 'black' }))).toEqual(['piste:2']);
  });

  test('a gondola also takes people down, a chair does not', () => {
    const down = route({ from: { x: 600, z: 1010 }, to: { x: 600, z: 1990 } });
    expect(stepsOf(down)).toEqual(['lift:1']);
    const chairDown = route({ from: { x: 20, z: 10 }, to: { kind: 'lift', id: 0 }, closed: new Set(['piste:0', 'piste:2']) });
    expect(chairDown).toBeNull();
  });

  test('walks between the place and the snow, and counts it', () => {
    const found = route({ from: { x: 100, z: 0 }, to: { x: 0, z: 990 } });
    expect(found.legs[0]).toMatchObject({ kind: 'walk' });
    expect(found.legs[0].metres).toBeCloseTo(100, 0);
    expect(found.metres).toBeCloseTo(found.legs.reduce((total, leg) => total + leg.metres, 0), 5);
  });

  test('each leg carries a continuous line to draw', () => {
    const found = route({ from: { kind: 'piste', id: 0 }, to: { x: 0, z: 1990 } });
    for (const leg of found.legs) {
      expect(leg.flat.length % 2).toBe(0);
      expect(leg.flat.length).toBeGreaterThanOrEqual(4);
    }
    const [first, second] = found.legs;
    expect(first.flat.slice(-2)).toEqual([0, 1000]);
    expect(second.flat.slice(0, 2)).toEqual([0, 1000]);
  });

  test('returns null for a place far from every piste and lift', () => {
    expect(route({ from: { x: 5000, z: 5000 }, to: { kind: 'piste', id: 0 } })).toBeNull();
    expect(route({ from: { kind: 'piste', id: 0 }, to: { x: 5000, z: 5000 } })).toBeNull();
  });

  test('a place to eat is a point, whatever its own kind says', () => {
    const bar = { id: 7, kind: 'bar', name: 'Bar', x: -200, z: 300 };
    const found = route({ from: { kind: 'piste', id: 0 }, to: bar });
    expect(found.legs.map((leg) => leg.kind)).toEqual(['piste', 'walk']);
    expect(found.legs[1].metres).toBeCloseTo(200, 0);
    const back = route({ from: bar, to: { x: 0, z: 990 } });
    expect(back.legs[0]).toMatchObject({ kind: 'walk' });
  });

  test('going to a piste means reaching its top, to ski it', () => {
    const found = route({ from: { x: 0, z: 1990 }, to: { kind: 'piste', id: 1 } });
    // Up the chair and down "Alta" to where "Baja" starts, not just across to its bottom end.
    expect(stepsOf(found)).toEqual(['lift:0', 'piste:0']);
  });

  test('a piste with no difficulty counts as red', () => {
    const pistes = [{ id: 0, name: null, diff: null, lines: [[0, 0, 0, 1000]] }];
    const plain = buildRouteGraph({ pistes, lifts: [] }, elevationAt);
    const request = { from: { x: 0, z: 10 }, to: { x: 0, z: 990 } };
    expect(findRoute(plain, { ...request, maxDiff: 'blue' }, pistes)).toBeNull();
    expect(findRoute(plain, { ...request, maxDiff: 'red' }, pistes)).not.toBeNull();
  });

  test('going to a lift means reaching its bottom station', () => {
    const found = route({ from: { kind: 'piste', id: 0 }, to: { kind: 'lift', id: 0 } });
    expect(stepsOf(found)).toEqual(['piste:0', 'piste:1']);
  });
});
