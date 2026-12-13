import { describe, expect, test } from 'vitest';
import { formatDuration, routeSteps } from './route-steps.js';

const DATA = {
  pistes: [
    { id: 0, name: 'Alta', diff: 'blue' },
    { id: 1, name: 'Baja', diff: 'red' },
    { id: 2, name: null, diff: 'black' },
    { id: 3, name: 'Alta', diff: 'blue' }, // a second line with the same name
  ],
  lifts: [{ id: 0, name: 'Silla', type: 'chair_lift' }],
};
const leg = (kind, id, metres, extra = {}) => ({ kind, id, metres, seconds: metres / 5, down: false, flat: [], ...extra });
const steps = (legs) => routeSteps(legs, DATA);

describe('routeSteps', () => {
  test('names each piste and lift, with its difficulty or type', () => {
    const result = steps([leg('piste', 0, 800), leg('lift', 0, 900), leg('piste', 1, 600)]);
    expect(result.map((step) => [step.kind, step.name])).toEqual([
      ['piste', 'Alta'],
      ['lift', 'Silla'],
      ['piste', 'Baja'],
    ]);
    expect(result[0].diff).toBe('blue');
    expect(result[1].type).toBe('chair_lift');
  });

  test('a short link joins the piste before it, and keeps the hardest difficulty', () => {
    const result = steps([leg('piste', 0, 800), leg('piste', 2, 40), leg('piste', 1, 600)]);
    expect(result.map((step) => step.name)).toEqual(['Alta', 'Baja']);
    expect(result[0]).toMatchObject({ metres: 840, diff: 'black' });
  });

  test('stretches of the same piste on both sides of a link become one step', () => {
    const result = steps([leg('piste', 0, 400), leg('piste', 1, 50), leg('piste', 3, 500)]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ name: 'Alta', metres: 950, seconds: 190 });
  });

  test('a short stretch right after a lift joins the piste that follows', () => {
    const result = steps([leg('lift', 0, 900), leg('walk', null, 20), leg('piste', 2, 80), leg('piste', 1, 600)]);
    expect(result.map((step) => step.kind)).toEqual(['lift', 'piste']);
    expect(result[1]).toMatchObject({ name: 'Baja', metres: 700 });
  });

  test('a long walk is a step of its own, a few metres between lifts are not', () => {
    const result = steps([leg('walk', null, 120), leg('lift', 0, 900), leg('walk', null, 15), leg('lift', 0, 900)]);
    expect(result.map((step) => step.kind)).toEqual(['walk', 'lift', 'lift']);
  });

  test('unnamed pistes are never merged with each other by name', () => {
    const result = steps([leg('piste', 2, 300), leg('lift', 0, 900), leg('piste', 2, 300)]);
    expect(result.map((step) => step.name)).toEqual([null, 'Silla', null]);
  });

  test('marks a cabin ridden downhill', () => {
    expect(steps([leg('lift', 0, 900, { down: true })])[0].down).toBe(true);
  });
});

describe('formatDuration', () => {
  test('reads as minutes, then hours and minutes', () => {
    expect(formatDuration(20)).toBe('<1 min');
    expect(formatDuration(25 * 60)).toBe('25 min');
    expect(formatDuration(65 * 60)).toBe('1 h 05 min');
  });
});
