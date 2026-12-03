import { describe, expect, test } from 'vitest';
import { RESORTS, isUnknownResort, resortById, resortFromUrl, resortHref } from './index.js';

const baqueira = resortById('baqueira');
const vallees = resortById('3-vallees');

describe('resort registry', () => {
  test('finds resorts by id and from the URL', () => {
    expect(baqueira.name).toBe('Baqueira Beret');
    expect(resortById('nope')).toBeNull();
    expect(resortFromUrl('?estacion=3-vallees&sel=pista-4')).toBe(vallees);
    expect(resortFromUrl('')).toBeNull();
    expect(resortFromUrl(resortHref('baqueira'))).toBe(baqueira);
  });

  test('old group invites open Baqueira, and unknown ids are flagged', () => {
    expect(resortFromUrl('?grupo=ABC123')).toBe(baqueira);
    expect(resortFromUrl('?estacion=3-vallees&grupo=ABC123')).toBe(vallees);
    expect(resortFromUrl('?sel=pista-4')).toBeNull();
    expect(isUnknownResort('?estacion=typo')).toBe(true);
    expect(isUnknownResort('?estacion=baqueira')).toBe(false);
    expect(isUnknownResort('')).toBe(false);
  });

  test.each(RESORTS)('$id is complete and self-consistent', (resort) => {
    expect(new Set(RESORTS.map((other) => other.id)).size).toBe(RESORTS.length);
    expect(resort.places.some((place) => place.name === resort.home.place)).toBe(true);
    for (const area of [resort.area, resort.detailArea]) {
      expect(area.west).toBeLessThan(area.east);
      expect(area.south).toBeLessThan(area.north);
    }
    // Every place and weather point falls in a sector the list knows how to show.
    for (const point of [...resort.places, ...resort.weatherSites]) {
      expect(resort.zoneOrder).toContain(resort.zoneOf(point.lon, point.lat));
    }
    const meeting = resort.meetingPoint;
    if (meeting && 'lon' in meeting) {
      expect(meeting.lon).toBeGreaterThan(resort.area.west);
      expect(meeting.lon).toBeLessThan(resort.area.east);
      expect(meeting.lat).toBeGreaterThan(resort.area.south);
      expect(meeting.lat).toBeLessThan(resort.area.north);
    }
    for (const bulletin of resort.liveResorts) {
      for (const zone of bulletin.zones) expect(resort.zoneOrder).toContain(zone);
    }
  });
});

describe('Baqueira Beret sectors', () => {
  const { zoneOf, isInDomain } = baqueira;

  test('assigns well-known places to their sector', () => {
    expect(zoneOf(0.9316, 42.6993)).toBe('Baqueira'); // Baqueira 1500
    expect(zoneOf(0.956, 42.695)).toBe('Baqueira'); // Pla de Baqueira
    expect(zoneOf(0.967, 42.728)).toBe('Beret'); // Pla de Beret
    expect(zoneOf(0.984, 42.733)).toBe('Beret'); // Dossau
    expect(zoneOf(0.987, 42.707)).toBe('Baciver');
    expect(zoneOf(0.98, 42.671)).toBe('Bonaigua');
    expect(zoneOf(0.993, 42.652)).toBe('Bonaigua'); // La Peülla
  });

  test('keeps the ski domain and leaves out the valley villages', () => {
    expect(isInDomain(0.9316, 42.6993)).toBe(true); // Baqueira 1500
    expect(isInDomain(0.993, 42.652)).toBe(true); // La Peülla
    expect(isInDomain(0.905, 42.7083)).toBe(false); // Salardú
    expect(isInDomain(1.004, 42.7604)).toBe(false); // Montgarri
  });
});

describe('Les 3 Vallées sectors', () => {
  const { zoneOf, isInDomain } = vallees;

  test('assigns well-known places to their sector', () => {
    expect(zoneOf(6.58, 45.298)).toBe('Val Thorens');
    expect(zoneOf(6.634, 45.415)).toBe('Courchevel');
    expect(zoneOf(6.594, 45.432)).toBe('Courchevel'); // La Tania
    expect(zoneOf(6.566, 45.397)).toBe('Méribel');
    expect(zoneOf(6.583, 45.37)).toBe('Méribel'); // Mottaret
    expect(zoneOf(6.537, 45.325)).toBe('Les Menuires');
    expect(zoneOf(6.505, 45.38)).toBe('Saint-Martin');
    expect(zoneOf(6.575, 45.25)).toBe('Orelle');
    expect(zoneOf(6.515, 45.3)).toBe('Les Menuires'); // La Masse
  });

  test('leaves out neighbouring Maurienne resorts', () => {
    expect(isInDomain(6.575, 45.25)).toBe(true); // Orelle
    expect(isInDomain(6.7, 45.2)).toBe(false); // La Norma
    expect(isInDomain(6.47, 45.22)).toBe(false); // Valmeinier side
    expect(isInDomain(6.69, 45.42)).toBe(true); // Courchevel east
  });
});
