import { describe, expect, test } from 'vitest';
import { parsePage as parseAramon } from './aramon.js';
import { fetchBulletin as fetchGrandvalira, parsePage as parseGrandvalira } from './grandvalira-resorts.js';
import { countOpen, decode } from './http.js';
import { madridToIso } from './madrid-time.js';
import { trim } from './open-piste.js';
import { parseReport } from './sierra-nevada.js';
import { parsePage as parseValdesqui } from './valdesqui.js';

describe('madridToIso', () => {
  test('converts winter and summer wall-clock times', () => {
    expect(madridToIso({ year: 2026, month: 12, day: 14, hour: 16, minute: 32 })).toBe('2026-12-14T15:32:00.000Z');
    expect(madridToIso({ year: 2026, month: 7, day: 1, hour: 9, minute: 5 })).toBe('2026-07-01T07:05:00.000Z');
  });

  test('gives null when a figure is missing', () => {
    expect(madridToIso({ year: 2026, month: 12, day: 14, hour: Number.NaN, minute: 0 })).toBeNull();
  });
});

describe('http helpers', () => {
  test('decodes UTF-8 and falls back to Latin-1', () => {
    expect(decode(new TextEncoder().encode('Peñón'))).toBe('Peñón');
    expect(decode(Uint8Array.from([0x50, 0x65, 0xf1, 0xf3, 0x6e]))).toBe('Peñón');
  });

  test('counts the open entries', () => {
    expect(countOpen([{ status: 'open' }, { status: 'closed' }, { status: 'scheduled' }])).toEqual({ open: 1, total: 3 });
  });
});

describe('open-piste', () => {
  test('keeps only the fields the app reads', () => {
    const detail = trim({
      lifts_updated_at: '2026-12-14T10:00:00Z',
      weather: { pistes_open: 3 },
      lifts: [{ name: 'Funitel', status: 'open', opening_time: '09:00', closing_time: '16:30', length: 900 }],
      pistes: [{ name: 'Plein Sud', status: 'closed', activity_type: 'downhill', colour: 'blue' }],
    });
    expect(detail.lifts).toEqual([{ name: 'Funitel', status: 'open', opening_time: '09:00', closing_time: '16:30' }]);
    expect(detail.pistes[0]).toEqual({
      name: 'Plein Sud',
      status: 'closed',
      opening_time: null,
      closing_time: null,
      activity_type: 'downhill',
    });
    expect(trim({}).lifts).toEqual([]);
  });
});

const aramonRow = (label, name, state) => `
  <div class="score-item">
    <div class="icon-slope" role="img" aria-label="${label}"><svg class="icon"></svg></div>
    <span class="score-item__text">${name}</span>
    <div class="tag-legend tag-legend--${state}"><span class="tag-legend__value-text">x</span></div>
  </div>`;

describe('Aramón', () => {
  const page = `
    <p class="intro-page__desc">Emitido a las 16:32 h del 14 de diciembre de 2026</p>
    <div class="score-item score-item--sm"><span class="score-item__text">Espesor de la nieve</span>
      <div class="tag-legend tag-legend--fill"><span>25 / 30</span></div></div>
    ${aramonRow('Tipo de pista', 'Fontanals', 'open')}
    ${aramonRow('Tipo de pista', 'Ixarsos', 'warning')}
    ${aramonRow('Tipo de pista', 'Mirador', 'close')}
    ${aramonRow('TSD', 'El Molino', 'process')}
    ${aramonRow('CT', 'Caragol', 'open')}
    <section id="specials-tracks">${aramonRow('Tipo de pista', 'Snowpark', 'open')}</section>`;

  test('reads pistes, lifts, totals and the time of the report', () => {
    const bulletin = parseAramon(page);
    expect(bulletin.lifts_updated_at).toBe('2026-12-14T15:32:00.000Z');
    expect(bulletin.pistes).toEqual([
      { name: 'Fontanals', status: 'open', activity_type: 'downhill' },
      { name: 'Ixarsos', status: 'open', activity_type: 'downhill' },
      { name: 'Mirador', status: 'closed', activity_type: 'downhill' },
    ]);
    expect(bulletin.lifts).toEqual([
      { name: 'El Molino', status: 'scheduled' },
      { name: 'Caragol', status: 'open' },
    ]);
    expect(bulletin.weather).toEqual({ pistes_open: 2, pistes_total: 3, lifts_open: 1, lifts_total: 2 });
  });

  test('refuses the page of a closed resort, which has no lists', () => {
    expect(() => parseAramon('<strong>Estación cerrada</strong>')).toThrow(/cerrada/);
    expect(() => parseAramon(aramonRow('Tipo de pista', 'Fontanals', 'open'))).toThrow(/remontes/);
  });

  test('skips a row with a state it does not know instead of mixing it with the next', () => {
    const rows = aramonRow('TSD', 'Raro', 'nuevo') + aramonRow('Tipo de pista', 'Mirador', 'close') + aramonRow('CT', 'Caragol', 'open');
    const bulletin = parseAramon(rows);
    expect(bulletin.lifts).toEqual([{ name: 'Caragol', status: 'open' }]);
    expect(bulletin.pistes.map((piste) => piste.name)).toEqual(['Mirador']);
  });
});

describe('Sierra Nevada', () => {
  const report = {
    Partes: [
      {
        Name: 'Hoy',
        Parte: {
          partenieve: {
            general: { fecha: '14/12/2026', hora: '16:39:36' },
            nieve: { espesorminimo: '20', espesormaximo: '40' },
            remontes: {
              '@abiertos': '21',
              tsveleta: { '@nombre': 'Ts. Veleta', '#text': 'True' },
              tqzayas: { '@nombre': 'Tq. Zayas', '#text': 'Prevision' },
              tsjara: { '@nombre': 'Ts. Jara', '#text': 'False' },
            },
            pistas: {
              paginas: {
                pagina: [
                  {
                    zona: {
                      '@nombre': 'Veleta',
                      aguila: {
                        '@nombre': 'Aguila',
                        '@dificultad': 'R',
                        '@estado': 'Parcial',
                        aguila1: { '@nombre': 'Aguila 1', '#text': 'True' },
                        aguila2: { '@nombre': 'Aguila 2', '#text': 'False' },
                      },
                      sinEstado: { '@nombre': 'Sin estado', '@dificultad': 'A' },
                      ochoa: { '@nombre': 'Paco Fdez Ochoa', '@dificultad': 'A', '@estado': 'False' },
                    },
                  },
                  { zona: [{ '@nombre': 'Esqui de fondo y Montaña', fondo: { '@nombre': 'Circuito Fondo', '@estado': 'True' } }] },
                ],
              },
            },
          },
        },
      },
      { Name: 'Previsión', Parte: {} },
    ],
  };

  test('reads lifts, pistes with their stretches, totals and snow', () => {
    const bulletin = parseReport(report);
    expect(bulletin.lifts_updated_at).toBe('2026-12-14T15:39:00.000Z');
    expect(bulletin.lifts).toEqual([
      { name: 'Ts. Veleta', status: 'open' },
      { name: 'Tq. Zayas', status: 'scheduled' },
      { name: 'Ts. Jara', status: 'closed' },
    ]);
    expect(bulletin.pistes).toEqual([
      { name: 'Aguila', status: 'open', activity_type: 'downhill' },
      { name: 'Aguila 1', status: 'open', activity_type: 'downhill' },
      { name: 'Aguila 2', status: 'closed', activity_type: 'downhill' },
      { name: 'Paco Fernández Ochoa', status: 'closed', activity_type: 'downhill' },
      { name: 'Circuito Fondo', status: 'open', activity_type: 'nordic' },
    ]);
    expect(bulletin.weather).toEqual({
      pistes_open: 1,
      pistes_total: 2,
      lifts_open: 1,
      lifts_total: 3,
      base_snow_depth_cm: 20,
      summit_snow_depth_cm: 40,
    });
  });

  test('refuses a report without lifts or pistes', () => {
    expect(() => parseReport({ Partes: [] })).toThrow();
    expect(() => parseReport(null)).toThrow();
  });
});

const valdesquiRow = (name, icon) => `<li>
  <span class="badge fs-6 d-inline-block text-white text-bg-info"></span>
  <span class="badge fs-6 d-inline-block text-white">${name}</span>
  <i class="fa fa-${icon}" aria-hidden="true"></i> </li>`;

describe('Valdesquí', () => {
  const page = `
    <section id="parte"><p class="text-primary pb-5">Actualizado el 10/02/2026,  9:15 am </p></section>
    <div id="pistas-remontes">
      <span data-title="Pistas abiertas">1</span>
      <ul>${valdesquiRow('Cuerda Larga', 'check text-success')}${valdesquiRow('Pe&#241;a del &Aacute;guila', 'times text-danger')}</ul>
      <span data-title="Remontes abiertos">1</span>
      <ul>${valdesquiRow('Collado', 'check text-success')}${valdesquiRow('Tubo', 'times text-danger')}</ul>
    </div>`;

  test('reads pistes, lifts, totals and the time of the report', () => {
    const bulletin = parseValdesqui(page);
    expect(bulletin.lifts_updated_at).toBe('2026-02-10T08:15:00.000Z');
    expect(bulletin.pistes.map((piste) => [piste.name, piste.status])).toEqual([
      ['Cuerda Larga', 'open'],
      ['Peña del Águila', 'closed'],
    ]);
    expect(bulletin.lifts).toEqual([
      { name: 'Collado', status: 'open' },
      { name: 'Tubo', status: 'closed' },
    ]);
    expect(bulletin.weather).toEqual({ pistes_open: 1, pistes_total: 2, lifts_open: 1, lifts_total: 2 });
  });

  test('reads afternoon times and refuses a page without the lists', () => {
    expect(parseValdesqui(page.replace('9:15 am', '11:00 pm')).lifts_updated_at).toBe('2026-02-10T22:00:00.000Z');
    expect(parseValdesqui(page.replace('9:15 am', '3:05 p. m.')).lifts_updated_at).toBe('2026-02-10T14:05:00.000Z');
    expect(() => parseValdesqui('<html></html>')).toThrow();
  });
});

const badge = (name, label, { beginners = false } = {}) => `
  <div class="badge badge--bg-color-red">
    <span class="badge__label">${name}</span>
    ${beginners ? '<span class="badge__debutant has-tooltip" aria-label="Zona de debutantes"><svg><path d="M0 0"/></svg> </span>' : ''}
    <span class="badge__icon has-tooltip" role="img" aria-label="${label}"><svg><use href="#i"/></svg> </span>
  </div>`;

describe('Grandvalira Resorts', () => {
  const page = `
    <span class="board-panel__subtitle">Última actualización: Lun, 14/12/2026 - 08:45</span>
    ${badge('Pistas Verde', 'Pistas Verde')}
    <a>Espesores de nieve</a><span class="label">Mín.</span> <span class="value">5 cm</span>
    <span class="label">Máx.</span> <span class="value">30 cm</span>
    <details class="board-details"><summary>${badge('Ordino Arcalís', 'Ordino Arcalís')}</summary>
      ${badge('Creussans', 'Telesilla - Cerrado')}
      ${badge('Els Vailets', 'Telesquí - Abierto', { beginners: true })}
      ${badge('Jardí de Neu', 'Tapiz - Previsión de apertura')}
      ${badge('L&#039;Hortell', 'Pista Azul - Parcialmente abierto')}
      ${badge('La Coma', 'Pista Roja - Cerrado')}
      ${badge('El Túnel', 'Pista Verde - En mantenimiento')}
      ${badge('Rara', 'Pista Negra - Estado nuevo')}
      ${badge('Kids Forest', 'Cerrado')}
      ${badge('Snowpark', 'Zona especial - Abierto')}
    </details>`;

  test('reads lifts and pistes of the sectors, totals, snow and the time of the page', () => {
    const bulletin = parseGrandvalira(page);
    expect(bulletin.lifts_updated_at).toBe('2026-12-14T07:45:00.000Z');
    expect(bulletin.lifts).toEqual([
      { name: 'Creussans', status: 'closed' },
      { name: 'Els Vailets', status: 'open' },
      { name: 'Jardí de Neu', status: 'scheduled' },
    ]);
    expect(bulletin.pistes).toEqual([
      { name: "L'Hortell", status: 'open', activity_type: 'downhill' },
      { name: 'La Coma', status: 'closed', activity_type: 'downhill' },
      { name: 'El Túnel', status: 'closed', activity_type: 'downhill' },
    ]);
    expect(bulletin.weather).toEqual({
      pistes_open: 1,
      pistes_total: 3,
      lifts_open: 1,
      lifts_total: 3,
      base_snow_depth_cm: 5,
      summit_snow_depth_cm: 30,
    });
  });

  test('refuses a page without sectors or lists, and a bulletin without its address', async () => {
    expect(() => parseGrandvalira('<html></html>')).toThrow();
    expect(() => parseGrandvalira(`<details>${badge('Creussans', 'Telesilla - Cerrado')}</details>`)).toThrow(/pistas/);
    await expect(fetchGrandvalira({ slug: 'x' })).rejects.toThrow(/dirección/);
  });
});
