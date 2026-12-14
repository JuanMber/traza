import { describe, expect, test } from 'vitest';
import {
  buildLive,
  closedKeys,
  formatUpdated,
  liveName,
  looseName,
  matchStatuses,
  nearestCam,
  statusLabel,
  summarize,
} from './live.js';
import { dayLabel, formatTemp, parseWeather, weatherLabel, weatherUrl } from './weather.js';

const data = {
  pistes: [
    { id: 0, name: 'Plein Sud', zone: 'Val Thorens' },
    { id: 1, name: 'Combe de Caron', zone: 'Val Thorens' },
    { id: 2, name: 'Combes', zone: 'Méribel' },
    { id: 3, name: null, zone: 'Val Thorens' },
  ],
  lifts: [
    { id: 0, name: 'Funitel Péclet', zone: 'Val Thorens' },
    { id: 1, name: 'Marmottons', zone: 'Val Thorens' },
  ],
};
const detail = {
  lifts_updated_at: '2026-12-02T14:00:00.000Z',
  weather: { pistes_open: 53, pistes_total: 84, lifts_open: 23, lifts_total: 29, summit_snow_depth_cm: 150, avalanche_risk: 2 },
  pistes: [
    { name: 'Plein Sud.', activity_type: 'downhill', status: 'open', opening_time: '09:05', closing_time: '16:20' },
    { name: 'Combe de Caron', activity_type: 'downhill', status: 'out_of_period' },
    { name: 'Combes', activity_type: 'downhill', status: 'open' },
    { name: 'Plein Sud', activity_type: 'sledge', status: 'closed' },
  ],
  lifts: [
    { name: 'Péclet', status: 'on_hold', opening_time: 'pronto' },
    { name: 'Tapis des Marmottons', status: 'closed' },
    { name: 'Tapis des Marmottons.', status: 'open' },
    { name: 'Rara', status: 'unknown' },
  ],
};
const bulletins = [{ zones: ['Val Thorens'], counted: true, detail }];

describe('live status', () => {
  test('normalises names', () => {
    expect(liveName('Tapis des Marmottons.')).toBe('marmottons');
    expect(liveName("Télécabine d'Orelle")).toBe('orelle');
    expect(liveName('Boulevard Cumin')).toBe('bd cumin');
    expect(liveName('Funitel')).toBe('funitel');
  });

  test('reads Spanish names the way the resort bulletins write them', () => {
    expect(liveName('Telesilla Veleta')).toBe(liveName('Ts. Veleta'));
    expect(liveName('Telesquí El Puente II')).toBe(liveName('Tq. Puente II'));
    expect(liveName('Alfombra Doble Dauro 2')).toBe(liveName('Alfombra Dauro II'));
    expect(liveName('Cuesta de las Artesillas')).toBe(liveName('Cuesta Artesillas'));
    expect(liveName('La Solana')).toBe('solana');
    expect(looseName('TSD6 Tosa Espiolets')).toBe('tosa espiolets');
    expect(liveName('TC10 Tarter')).not.toBe(liveName('TSD4 Tarter'));
    expect(liveName('Telecadira Serra I')).toBe(liveName('la Serra I'));
    expect(liveName("l'Abarsetar")).toBe(liveName('Abarsetar'));
    expect(liveName('Principiantes 4')).toBe(liveName('Principiantes IV'));
    expect(liveName('V')).toBe('v');
    expect(liveName('La')).toBe('la');
    expect(liveName('Loze A')).not.toBe(liveName('Loze'));
    expect(liveName('Vuelta a Zahareña')).toBe(liveName('Vuelta Zahareña'));
  });

  test('a lift code is ignored only when it leaves no doubt', () => {
    const map = {
      pistes: [],
      lifts: [
        { id: 0, name: 'TC8 Canillo', zone: 'A' },
        { id: 1, name: 'TC10 Tarter', zone: 'A' },
        { id: 2, name: 'TSD4 Tarter', zone: 'A' },
        { id: 3, name: 'TK Espiolets', zone: 'A' },
        { id: 4, name: 'Tapis Espiolets', zone: 'A' },
      ],
    };
    const detail = {
      lifts: [
        { name: 'Canillo', status: 'open' },
        { name: 'TC10 Tarter', status: 'open' },
        { name: 'TSD4 Tarter', status: 'closed' },
        { name: 'TLC2 Espiolets', status: 'open' },
      ],
    };
    const statuses = matchStatuses([{ zones: ['A'], detail }], map);
    expect(statuses['lift:0'].status).toBe('open');
    expect(statuses['lift:1'].status).toBe('open');
    expect(statuses['lift:2'].status).toBe('closed');
    expect(statuses['lift:3']).toBeUndefined();
    expect(statuses['lift:4']).toBeUndefined();
  });

  test('matches by name inside the zones of the bulletin only', () => {
    const statuses = matchStatuses(bulletins, data);
    expect(statuses['piste:0']).toEqual({ status: 'open', opens: '09:05', closes: '16:20' });
    expect(statuses['piste:1'].status).toBe('closed');
    expect(statuses['piste:2']).toBeUndefined();
    expect(statuses['piste:3']).toBeUndefined();
    expect(statuses['lift:0']).toEqual({ status: 'hold', opens: null, closes: null });
    expect(statuses['lift:1'].status).toBe('open');
  });

  test('survives malformed bulletins', () => {
    const odd = { pistes: 'x', lifts: [null, { name: 3 }, { name: 'Marmottons', status: 'constructor' }, { name: '...', status: 'open' }] };
    expect(matchStatuses([{ zones: ['Val Thorens'], detail: odd }], data)).toEqual({});
  });

  test('summarises totals and snow', () => {
    expect(summarize([...bulletins, { detail: { weather: { pistes_open: 2, pistes_total: 10, avalanche_risk: 3 } } }])).toMatchObject({
      pistesOpen: 55,
      pistesTotal: 94,
      liftsOpen: 23,
      snowTop: 150,
      snowBase: null,
      avalanche: 3,
    });
  });

  test('builds live state and drops stale or empty bulletins', () => {
    const now = Date.parse('2026-12-02T20:00:00.000Z');
    const live = buildLive(bulletins, data, now);
    expect(live.updatedAt).toBe(Date.parse(detail.lifts_updated_at));
    expect(closedKeys(live)).toEqual(new Set(['piste:1']));
    expect(buildLive(bulletins, data, now + 40 * 3600 * 1000)).toBeNull();
    expect(buildLive([], data, now)).toBeNull();
    const stale = { zones: ['Méribel'], counted: true, detail: { ...detail, lifts_updated_at: '2026-11-20T14:00:00.000Z' } };
    const mixed = buildLive([stale, ...bulletins], data, now);
    expect(mixed.statuses['piste:2']).toBeUndefined();
    expect(mixed.summary.pistesTotal).toBe(84);
    expect(closedKeys(null).size).toBe(0);
  });

  test('labels follow the gender of the feature', () => {
    expect(statusLabel('closed', 'piste')).toBe('Cerrada');
    expect(statusLabel('closed', 'lift')).toBe('Cerrado');
    expect(statusLabel(undefined, 'lift')).toBe('Sin dato');
  });

  test('formats the update time relative to today', () => {
    const now = new Date(2026, 11, 2, 20, 0).getTime();
    expect(formatUpdated(new Date(2026, 11, 2, 15, 1).getTime(), now)).toBe('hoy 15:01');
    expect(formatUpdated(new Date(2026, 11, 1, 15, 1).getTime(), now)).toBe('ayer 15:01');
    expect(formatUpdated(new Date(2026, 10, 28, 9, 5).getTime(), now)).toMatch(/^28 nov/);
  });

  test('finds the webcam nearest to either end of a lift', () => {
    const cams = [
      { id: 0, x: 5000, z: 0 },
      { id: 1, x: 900, z: 100 },
    ];
    expect(nearestCam({ line: [0, 0, 1000, 0] }, cams).id).toBe(1);
    expect(nearestCam({ line: [0, 0, 1000, 0] }, [cams[0]])).toBeNull();
    expect(nearestCam({ line: [] }, cams)).toBeNull();
  });
});

describe('weather', () => {
  const sites = [
    { id: 'a', name: 'A', lon: 6.5, lat: 45.3, ele: 2300 },
    { id: 'b', name: 'B', lon: 6.6, lat: 45.4, ele: 1450 },
  ];
  const block = {
    current: { temperature_2m: -3.4, apparent_temperature: -8, wind_speed_10m: 12, wind_gusts_10m: 30, weather_code: 73 },
    daily: { time: ['2026-12-02', '2026-12-03'], weather_code: [3, 71], temperature_2m_max: [2, 1], temperature_2m_min: [-4, -6], snowfall_sum: [0, 12] },
  };

  test('builds one request for all sites', () => {
    const url = new URL(weatherUrl(sites));
    expect(url.origin).toBe('https://api.open-meteo.com');
    expect(url.searchParams.get('latitude')).toBe('45.3,45.4');
    expect(url.searchParams.get('elevation')).toBe('2300,1450');
  });

  test('parses several sites and drops the unusable ones', () => {
    const parsed = parseWeather([block, { current: {} }], sites);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ id: 'a', now: { temp: -3.4, gusts: 30, code: 73 } });
    expect(parsed[0].days[1]).toEqual({ date: '2026-12-03', code: 71, max: 1, min: -6, snow: 12 });
    expect(parseWeather(block, [sites[0]])).toHaveLength(1);
    expect(parseWeather(null, sites)).toEqual([]);
  });

  test('labels codes, temperatures and days', () => {
    expect(weatherLabel(0).text).toBe('Despejado');
    expect(weatherLabel(73).text).toBe('Nieve');
    expect(weatherLabel(95).text).toBe('Tormenta');
    expect(weatherLabel(null).text).toBe('Sin dato');
    expect(formatTemp(-3.4)).toBe('−3°');
    expect(formatTemp(null)).toBe('–');
    expect(dayLabel('2026-12-02', 0)).toBe('Hoy');
    expect(dayLabel('2026-12-04', 2)).toMatch(/vie/);
  });
});
