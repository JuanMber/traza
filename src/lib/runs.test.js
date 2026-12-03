import { describe, expect, test } from 'vitest';
import { badgeText, badgesOf, dayKey, daySummary, readRuns, statsText, summaryText } from './runs.js';

const at = (hour, minute = 0) => new Date(2026, 11, 3, hour, minute, 0).getTime();
const MEMBERS = [
  { uid: 'ana', name: 'Ana', photo: null },
  { uid: 'juan', name: 'Juan', photo: null },
  { uid: 'leo', name: 'Leo', photo: null },
];
const PISTES = [
  { id: 0, drop: 300, len: 1500 },
  { id: 1, drop: 500, len: 2700 },
];

describe('reading runs', () => {
  test('keys the day in local time', () => {
    expect(dayKey(at(0, 1))).toBe('2026-12-03');
    expect(dayKey(new Date(2026, 0, 9, 23, 59).getTime())).toBe('2026-01-09');
  });

  test('keeps the valid runs of one resort, oldest first', () => {
    const raw = {
      juan: { b: { r: 'baqueira', p: 1, t: 30 }, a: { r: 'baqueira', p: 0, t: 30 } },
      ana: { c: { r: 'baqueira', p: 0, t: 10 }, d: { r: '3-vallees', p: 0, t: 5 } },
      leo: { e: { r: 'baqueira', p: '1', t: 1 }, f: { r: 'baqueira', p: 1 }, g: null },
      bad: 'x',
    };

    const runs = readRuns(raw, 'baqueira');

    expect(runs.map((run) => run.id)).toEqual(['c', 'a', 'b']);
    expect(runs[0]).toEqual({ uid: 'ana', id: 'c', piste: 0, t: 10 });
    expect(readRuns(null, 'baqueira')).toEqual([]);
  });
});

describe('badges', () => {
  test('nobody holds a badge before the first run', () => {
    expect(badgesOf([], at(10))).toEqual([]);
  });

  test('a single run opens the day but does not close it', () => {
    expect(badgesOf([{ uid: 'ana', t: at(9) }], at(18))).toEqual([
      { id: 'first', uid: 'ana', t: at(9), provisional: false },
    ]);
  });

  test('the last run is provisional until the lifts close', () => {
    const runs = [
      { uid: 'ana', t: at(9) },
      { uid: 'juan', t: at(11) },
    ];

    const [, during] = badgesOf(runs, at(12));
    const [, after] = badgesOf(runs, at(17));

    expect(during).toEqual({ id: 'last', uid: 'juan', t: at(11), provisional: true });
    expect(after.provisional).toBe(false);
    expect(badgeText(during)).toBe('Último en bajar (por ahora)');
    expect(badgeText(after)).toBe('Último en bajar');
  });
});

describe('summary of the day', () => {
  const runs = [
    { uid: 'ana', id: 'a', piste: 0, t: at(9, 5) },
    { uid: 'juan', id: 'b', piste: 1, t: at(9, 30) },
    { uid: 'juan', id: 'c', piste: 1, t: at(10) },
    { uid: 'gone', id: 'd', piste: 1, t: at(8) },
    { uid: 'ana', id: 'e', piste: 99, t: at(16, 50) },
  ];

  test('adds up each member, most vertical first, without strangers or unknown pistes', () => {
    const summary = daySummary({ runs, members: MEMBERS, pistes: PISTES, now: at(18) });

    expect(summary.runs).toBe(3);
    expect(summary.rows.map((row) => row.uid)).toEqual(['juan', 'ana']);
    expect(summary.rows[0]).toMatchObject({ runs: 2, pistes: 1, drop: 1000, len: 5400 });
    expect(summary.rows[0].badges.map((badge) => badge.id)).toEqual(['last']);
    expect(summary.rows[1].badges.map((badge) => badge.id)).toEqual(['first']);
  });

  test('describes a row in words', () => {
    expect(statsText({ runs: 1, drop: 300, len: 1500 })).toBe('1 bajada · 300 m de desnivel · 1,5 km');
    expect(statsText({ runs: 2, drop: 800, len: 4200 })).toBe('2 bajadas · 800 m de desnivel · 4,2 km');
  });

  test('writes the day as text to share, without the group code', () => {
    const summary = daySummary({ runs, members: MEMBERS, pistes: PISTES, now: at(18) });

    const text = summaryText({
      summary,
      groupName: 'Los de siempre',
      resortName: 'Baqueira Beret',
      appName: 'Traza',
      url: 'https://example.org/?estacion=baqueira',
      now: at(18),
    });

    expect(text.split('\n')).toEqual([
      'Resumen del día · Los de siempre',
      'Baqueira Beret · 3 de diciembre',
      '',
      '🥇 Primera huella: Ana (09:05)',
      '🌙 Último en bajar: Juan (10:00)',
      '',
      'Juan: 2 bajadas · 1000 m de desnivel · 5,4 km',
      'Ana: 1 bajada · 300 m de desnivel · 1,5 km',
      '',
      'Hecho con Traza: https://example.org/?estacion=baqueira',
    ]);
  });
});
