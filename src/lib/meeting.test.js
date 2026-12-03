import { describe, expect, test } from 'vitest';
import { findMeetingPoint, isAtMeetingPoint } from './meeting.js';

const data = {
  food: [
    { id: 3, name: 'Cafetería Bosque', x: 0, z: 0 },
    { id: 10, name: 'Möet Winter Lounge', x: 1142, z: -799 },
  ],
};
const spec = { kind: 'food', match: 'winter lounge', name: 'Moët Winter Lounge' };

describe('meeting point', () => {
  test('finds the place by name, ignoring accents and case, and fixes its spelling', () => {
    const { data: fixed, point } = findMeetingPoint(data, spec);
    expect(point).toEqual({ kind: 'food', id: 10, name: 'Moët Winter Lounge', x: 1142, z: -799 });
    expect(fixed.food[1].name).toBe('Moët Winter Lounge');
    expect(data.food[1].name).toBe('Möet Winter Lounge'); // the original data is not touched
  });

  test('leaves the data alone when the place is missing or not configured', () => {
    expect(findMeetingPoint(data, { ...spec, match: 'nowhere' })).toEqual({ data, point: null });
    expect(findMeetingPoint(data, null)).toEqual({ data, point: null });
  });

  test('a place given by coordinates becomes a bare point', () => {
    const withFrame = { ...data, frame: { fromLonLat: (lon, lat) => [lon * 1000 + 0.4, lat * -1000] } };
    const { data: same, point } = findMeetingPoint(withFrame, { name: 'Hamacas', lon: 6.58, lat: 45.296 });
    expect(point).toEqual({ kind: null, id: null, name: 'Hamacas', x: 6580, z: -45296 });
    expect(same).toBe(withFrame);
  });

  test('someone within 80 m is at the meeting point', () => {
    const point = { x: 100, z: 100 };
    expect(isAtMeetingPoint(point, { x: 150, z: 140 })).toBe(true);
    expect(isAtMeetingPoint(point, { x: 200, z: 100 })).toBe(false);
    expect(isAtMeetingPoint(null, { x: 0, z: 0 })).toBe(false);
  });
});
