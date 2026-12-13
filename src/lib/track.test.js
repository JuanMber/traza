import { describe, expect, test } from 'vitest';
import { addFix, breakTrack, dateKey, daySummary, emptyDay, restoreDay, toGpx } from './track.js';

const T0 = new Date(2026, 11, 14, 10, 0, 0).getTime();

/** A fix `seconds` after the start, `x` metres along a slope that drops `drop` metres per metre. */
const fix = (seconds, x, { drop = 0.2, accuracy = 5, speed = null, ele = null } = {}) => ({
  x,
  z: 0,
  lon: 6.58 + x / 100000,
  lat: 45.3,
  ele: ele ?? 2500 - x * drop,
  accuracy,
  speed,
  t: T0 + seconds * 1000,
});

const run = (fixes, day = emptyDay(dateKey(T0))) => fixes.reduce(addFix, day);

describe('addFix', () => {
  test('adds up the distance skied downhill and the metres dropped', () => {
    const day = run([fix(0, 0), fix(5, 50), fix(10, 100), fix(15, 150)]);

    expect(day.skiMetres).toBeCloseTo(150);
    expect(day.dropMetres).toBeCloseTo(30);
    expect(day.liftMetres).toBe(0);
  });

  test('counts the ride up as lift, not as skiing', () => {
    const day = run([fix(0, 0, { ele: 2000 }), fix(10, 50, { ele: 2015 }), fix(20, 100, { ele: 2030 })]);

    expect(day.skiMetres).toBe(0);
    expect(day.liftMetres).toBeCloseTo(100);
    expect(day.maxKmh).toBe(0);
  });

  test('keeps the highest speed, taken from the GPS when it gives one', () => {
    const day = run([fix(0, 0), fix(5, 50, { speed: 12 }), fix(10, 100, { speed: 19 }), fix(15, 150, { speed: 14 })]);

    expect(day.maxKmh).toBeCloseTo(19 * 3.6);
  });

  test('works out the speed from the distance when the GPS gives none', () => {
    const day = run([fix(0, 0), fix(5, 100)]);

    expect(day.maxKmh).toBeCloseTo(72);
  });

  test('ignores a fix that is too imprecise', () => {
    const day = run([fix(0, 0), fix(5, 400, { accuracy: 80 }), fix(10, 100)]);

    expect(day.skiMetres).toBeCloseTo(100);
  });

  test('ignores an impossible jump of the GPS', () => {
    const day = run([fix(0, 0), fix(1, 900), fix(10, 100)]);

    expect(day.skiMetres).toBeCloseTo(100);
    expect(day.maxKmh).toBeCloseTo(36);
  });

  test('recovers at once when the stored point was the wrong one', () => {
    const day = run([fix(0, 5000), fix(5, 50), fix(10, 100), fix(15, 150), fix(20, 200)]);

    expect(day.skiMetres).toBeCloseTo(100);
  });

  test('does not take a one-metre wobble of the terrain for a lift', () => {
    const day = run([fix(0, 0, { ele: 2000 }), fix(2, 20, { ele: 2001 }), fix(4, 40, { ele: 2000 })]);

    expect(day.liftMetres).toBe(0);
    expect(day.skiMetres).toBeCloseTo(40);
  });

  test('does not add the jitter of someone standing still', () => {
    const day = run([fix(0, 0), fix(5, 3), fix(10, 1), fix(15, 4), fix(20, 2)]);

    expect(day.skiMetres).toBe(0);
  });

  test('does not count a slow walk as skiing', () => {
    const day = run([fix(0, 0, { drop: 0 }), fix(20, 20, { drop: 0 }), fix(40, 40, { drop: 0 })]);

    expect(day.skiMetres).toBe(0);
    expect(day.maxKmh).toBe(0);
  });

  test('does not join two points separated by a long silence', () => {
    const day = run([fix(0, 0), fix(5, 50), fix(600, 3000), fix(605, 3050)]);

    expect(day.skiMetres).toBeCloseTo(100);
  });

  test('never changes the day it was given', () => {
    const before = run([fix(0, 0)]);
    const copy = JSON.stringify(before);

    addFix(before, fix(5, 50));

    expect(JSON.stringify(before)).toBe(copy);
  });

  test('stops storing track points at the limit, but keeps counting', () => {
    const many = Array.from({ length: 30 }, (_, index) => fix(index * 5, index * 50));

    const day = run(many, { ...emptyDay(dateKey(T0)), trackLimit: 10 });

    expect(day.track).toHaveLength(10);
    expect(day.skiMetres).toBeCloseTo(29 * 50);
  });
});

describe('breakTrack', () => {
  test('keeps the next fix from being joined to the last one', () => {
    const before = run([fix(0, 0), fix(5, 50)]);

    const day = [fix(60, 900), fix(65, 950)].reduce(addFix, breakTrack(before));

    expect(day.skiMetres).toBeCloseTo(100);
  });
});

describe('restoreDay', () => {
  test('gives back the figures and the track of a saved day', () => {
    const saved = JSON.parse(JSON.stringify(run([fix(0, 0), fix(5, 50)])));

    const day = restoreDay(saved);

    expect(day.skiMetres).toBeCloseTo(50);
    expect(day.track).toHaveLength(2);
    expect(day.last).toBeNull();
  });

  test('starts damaged figures at zero and restores the track limit', () => {
    const day = restoreDay({ date: '2026-12-14', track: [[1, 2, 3, 4], 'x'], skiMetres: 'many' });

    expect(day.skiMetres).toBe(0);
    expect(day.dropMetres).toBe(0);
    expect(day.track).toEqual([[1, 2, 3, 4]]);
    expect(day.trackLimit).toBe(emptyDay('x').trackLimit);
  });

  test('refuses what is not a day', () => {
    expect(restoreDay(null)).toBeNull();
    expect(restoreDay({ date: 3 })).toBeNull();
  });
});

describe('daySummary', () => {
  test('gives rounded figures ready to show', () => {
    const day = run([fix(0, 0), fix(100, 1234, { speed: 17.3 })]);

    expect(daySummary(day)).toEqual({ km: 1.2, liftKm: 0, drop: 247, maxKmh: 62 });
  });
});

describe('dateKey', () => {
  test('is the local calendar day', () => {
    expect(dateKey(T0)).toBe('2026-12-14');
  });
});

describe('toGpx', () => {
  test('writes one track point per stored position, in order', () => {
    const day = run([fix(0, 0), fix(5, 50), fix(10, 100)]);

    const gpx = toGpx(day, 'Les 3 Vallées');

    expect(gpx.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(gpx.match(/<trkpt /g)).toHaveLength(3);
    expect(gpx).toContain('<trkpt lat="45.300000" lon="6.580000">');
    expect(gpx).toContain(`<time>${new Date(T0).toISOString()}</time>`);
    expect(gpx).toContain('<ele>2500</ele>');
  });

  test('escapes the name of the resort', () => {
    const gpx = toGpx(run([fix(0, 0)]), 'A & B <x>');

    expect(gpx).toContain('<name>A &amp; B &lt;x&gt; · 2026-12-14</name>');
  });
});
