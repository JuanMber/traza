import { describe, expect, test } from 'vitest';
import { categoryCounts, collectionOf, kindOfTab, listItems, pisteSummary, searchAll, tabOfKind } from './catalog.js';
import { readUrlState, sunClockOf, writeUrlState } from '../store.js';

const data = {
  resort: { zoneOrder: ['Baqueira', 'Beret', 'Baciver', 'Bonaigua'] },
  pistes: [
    { id: 0, name: 'Pla de Baqueira Azul', diff: 'blue', zone: 'Baqueira', len: 1500 },
    { id: 1, name: 'Escornacrabes', diff: 'black', zone: 'Baqueira', len: 1600 },
    { id: 2, name: 'Peülla', diff: 'red', zone: 'Bonaigua', len: 2900 },
    { id: 3, name: null, diff: 'blue', zone: 'Beret', len: 400 },
  ],
  lifts: [{ id: 0, name: 'TSD Jorge Jordana', zone: 'Baqueira' }],
  food: [{ id: 0, name: 'Cafetería Bosque', zone: 'Baqueira' }],
  services: [
    { id: 0, name: 'Aseos', kind: 'toilets', zone: 'Baqueira' },
    { id: 1, name: 'Farmacia Aran', kind: 'pharmacy', zone: 'Beret' },
  ],
};
const filters = { tab: 'pistes', query: '', zone: null, hiddenDiffs: [] };

describe('catalog', () => {
  test('maps tabs and kinds both ways', () => {
    expect(kindOfTab('food')).toBe('food');
    expect(tabOfKind('lift')).toBe('lifts');
    expect(collectionOf(data, 'food')).toHaveLength(1);
    expect(collectionOf({ pistes: [], lifts: [] }, 'food')).toEqual([]);
  });

  test('groups by zone with Baqueira first and skips unnamed features', () => {
    const sections = listItems(data, filters);
    expect(sections.map((section) => section.zone)).toEqual(['Baqueira', 'Bonaigua']);
    expect(sections[0].items).toHaveLength(2);
  });

  test('search ignores accents and case', () => {
    const sections = listItems(data, { ...filters, query: ' PEULLA' });
    expect(sections).toHaveLength(1);
    expect(sections[0].items[0].name).toBe('Peülla');
  });

  test('keeps only what the bulletin confirms open', () => {
    const live = { statuses: { 'piste:0': { status: 'open' }, 'piste:1': { status: 'closed' }, 'piste:2': { status: 'scheduled' } } };
    const sections = listItems(data, { ...filters, onlyOpen: true, live });
    expect(sections.flatMap((section) => section.items).map((item) => item.name)).toEqual(['Pla de Baqueira Azul', 'Peülla']);
    expect(listItems(data, { ...filters, onlyOpen: true, live: null })).toHaveLength(2);
    expect(listItems(data, { ...filters, tab: 'food', onlyOpen: true, live })).toHaveLength(1);
  });

  test('filters by zone and hidden difficulties', () => {
    const sections = listItems(data, { ...filters, zone: 'Baqueira', hiddenDiffs: ['black'] });
    expect(sections[0].items.map((item) => item.name)).toEqual(['Pla de Baqueira Azul']);
  });

  test('difficulty filters do not apply to other tabs', () => {
    expect(listItems(data, { ...filters, tab: 'food', hiddenDiffs: ['blue'] })[0].items).toHaveLength(1);
  });

  test('summarises named pistes', () => {
    expect(pisteSummary(data.pistes)).toEqual({ counts: { blue: 1, black: 1, red: 1 }, total: 3, km: 6 });
  });
});

describe('url state', () => {
  test('round-trips season, selection and sun time', () => {
    const state = { season: 'summer', selected: { kind: 'food', id: 12 }, sunOn: true, sunMinutes: 690 };
    const query = writeUrlState(state);
    expect(query).toBe('?vista=summer&sel=comer-12&sol=1130');
    expect(readUrlState(query)).toEqual(state);
  });

  test('keeps the resort in the URL', () => {
    const state = { season: 'winter', selected: { kind: 'piste', id: 4 }, sunOn: false, sunMinutes: 660 };
    expect(writeUrlState({ ...state, resort: 'baqueira' })).toBe('?estacion=baqueira&sel=pista-4');
  });

  test('lists services and narrows them to one kind', () => {
    const all = listItems(data, { ...filters, tab: 'services' });
    expect(all.flatMap((section) => section.items)).toHaveLength(2);
    const one = listItems(data, { ...filters, tab: 'services', serviceKind: 'pharmacy' });
    expect(one.flatMap((section) => section.items).map((item) => item.name)).toEqual(['Farmacia Aran']);
    expect(tabOfKind('service')).toBe('services');
    expect(readUrlState('?sel=servicio-3').selected).toEqual({ kind: 'service', id: 3 });
  });

  test('searches every category at once', () => {
    const sections = searchAll(data, ' OS');
    expect(sections.map((section) => [section.zone, section.kind, section.items.map((item) => item.name)])).toEqual([
      ['Comer', 'food', ['Cafetería Bosque']],
      ['Servicios', 'service', ['Aseos']],
    ]);
    expect(searchAll(data, '   ')).toEqual([]);
    expect(listItems(data, filters)[0].kind).toBe('piste');
    expect(categoryCounts(data)).toMatchObject({ pistes: 3, lifts: 1, food: 1, services: 2, cams: 0 });
  });

  test('the sun slider opens at the current time, inside its range', () => {
    expect(sunClockOf(new Date(2026, 11, 3, 10, 52))).toBe(645);
    expect(sunClockOf(new Date(2026, 11, 3, 3, 0))).toBe(360);
    expect(sunClockOf(new Date(2026, 11, 3, 23, 30))).toBe(1260);
  });

  test('defaults are left out of the URL', () => {
    expect(writeUrlState({ season: 'winter', selected: null, sunOn: false, sunMinutes: 660 })).toBe('');
  });

  test('ignores malformed values', () => {
    expect(readUrlState('?vista=spring&sel=pista-x&sol=9999')).toEqual({
      season: 'winter',
      selected: null,
      sunOn: false,
      sunMinutes: 660,
    });
  });
});
