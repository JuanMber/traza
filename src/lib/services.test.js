import { describe, expect, test } from 'vitest';
import { SERVICE_KINDS, serviceHours, serviceKindOf, serviceLabel, serviceName } from './services.js';

describe('services', () => {
  test('classifies OpenStreetMap tags', () => {
    expect(serviceKindOf({ amenity: 'toilets' })).toBe('toilets');
    expect(serviceKindOf({ amenity: 'clinic' })).toBe('medical');
    expect(serviceKindOf({ emergency: 'mountain_rescue' })).toBe('rescue');
    expect(serviceKindOf({ shop: 'ski' })).toBe('rental');
    expect(serviceKindOf({ shop: 'ticket' })).toBe('tickets');
    expect(serviceKindOf({ amenity: 'bank', atm: 'yes' })).toBe('atm');
    expect(serviceKindOf({ tourism: 'information', information: 'office' })).toBe('info');
  });

  test('leaves out what is not a public service', () => {
    expect(serviceKindOf({ amenity: 'bank' })).toBeNull();
    expect(serviceKindOf({ amenity: 'parking' })).toBeNull();
    expect(serviceKindOf({ amenity: 'parking', name: 'P1' })).toBe('parking');
    expect(serviceKindOf({ amenity: 'toilets', access: 'customers' })).toBeNull();
    expect(serviceKindOf({ tourism: 'information', information: 'board' })).toBeNull();
    expect(serviceKindOf({ amenity: 'constructor' })).toBeNull();
    expect(serviceKindOf({})).toBeNull();
  });

  test('names unnamed services after their kind', () => {
    expect(serviceName({ name: ' Farmacia Aran ' }, 'pharmacy')).toBe('Farmacia Aran');
    expect(serviceName({}, 'toilets')).toBe('Aseos');
    expect(serviceLabel('nope')).toBe('Servicio');
    expect(new Set(SERVICE_KINDS.map((kind) => kind.id)).size).toBe(SERVICE_KINDS.length);
  });

  test('keeps only short opening hours', () => {
    expect(serviceHours({ opening_hours: 'Mo-Su 09:00-17:00' })).toBe('Mo-Su 09:00-17:00');
    expect(serviceHours({ opening_hours: 'x'.repeat(200) })).toBeNull();
    expect(serviceHours({})).toBeNull();
  });
});
