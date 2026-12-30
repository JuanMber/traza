import { describe, expect, test } from 'vitest';
import { isAtMeetingPoint, meetingInUse, placeMeeting, readMeeting, spotOfFeature } from './meeting.js';

const spot = { name: 'Terraza', lon: 0.95, lat: 42.7 };

describe('readMeeting', () => {
  test('keeps only the known fields, with a clean name', () => {
    expect(readMeeting({ name: '  Terraza ', lon: 0.95, lat: 42.7, extra: 1 })).toEqual(spot);
  });

  test.each([
    null,
    'Terraza',
    { lon: 1, lat: 2 },
    { name: ' ', lon: 1, lat: 2 },
    { name: 'A', lon: '1', lat: 2 },
    { name: 'A', lon: 181, lat: 2 },
    { name: 'A', lon: 1, lat: -91 },
    { name: 'A', lon: NaN, lat: 2 },
  ])('rejects %j', (raw) => {
    expect(readMeeting(raw)).toBeNull();
  });
});

describe('placeMeeting', () => {
  const map = {
    frame: { fromLonLat: (lon, lat) => [lon * 1000, lat * -10] },
    heightmap: { contains: (x) => Math.abs(x) < 1000 },
  };

  test('puts the point on the map', () => {
    expect(placeMeeting(spot, map)).toEqual({ ...spot, x: 950, z: -427 });
  });

  test('a point outside this map, or no point, gives nothing', () => {
    expect(placeMeeting({ ...spot, lon: 2 }, map)).toBeNull();
    expect(placeMeeting(null, map)).toBeNull();
  });
});

describe('meetingInUse', () => {
  const mine = { ...spot, name: 'Mío' };

  test('the group point takes the place of the personal one', () => {
    expect(meetingInUse({ own: mine, group: spot })).toEqual({ ...spot, shared: true });
    expect(meetingInUse({ own: mine, group: null })).toEqual({ ...mine, shared: false });
  });

  test('nothing chosen shows nothing', () => {
    expect(meetingInUse({ own: null, group: null })).toBeNull();
  });
});

describe('spotOfFeature', () => {
  const heightmap = { sample: (x) => x }; // higher towards the east

  test('a place is its own point', () => {
    expect(spotOfFeature({ x: 3, z: 4 }, 'food', heightmap)).toEqual({ x: 3, z: 4 });
  });

  test('a piste is met at its top and a lift at its bottom station', () => {
    expect(spotOfFeature({ lines: [[10, 1, 20, 2, 90, 3]] }, 'piste', heightmap)).toEqual({ x: 90, z: 3 });
    expect(spotOfFeature({ line: [90, 3, 20, 2, 10, 1] }, 'lift', heightmap)).toEqual({ x: 10, z: 1 });
  });
});

describe('isAtMeetingPoint', () => {
  test('someone within 80 m is at the meeting point', () => {
    const point = { x: 100, z: 100 };
    expect(isAtMeetingPoint(point, { x: 150, z: 140 })).toBe(true);
    expect(isAtMeetingPoint(point, { x: 200, z: 100 })).toBe(false);
    expect(isAtMeetingPoint(null, { x: 0, z: 0 })).toBe(false);
  });
});
