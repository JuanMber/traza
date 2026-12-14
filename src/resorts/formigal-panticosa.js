// Everything that is specific to Formigal-Panticosa: what the data scripts download and how the app
// presents it. Pure data and functions, so both the scripts (Node) and the app can import it.

/**
 * Approximate sector of a point. Formigal is four valleys side by side, from Sextas (east) to
 * Portalet (north-west); Panticosa is a separate area further down the Tena valley.
 * It is a geometric rule of thumb, not the official sector boundary.
 */
function zoneOf(lon, lat) {
  if (lon > -0.32) return 'Panticosa';
  if (lat > 42.786) return 'Portalet';
  if (lon < -0.405 && lat > 42.766) return 'Anayet';
  if (lon < -0.397) return 'Sarrios';
  return 'Sextas';
}

/** False for what is not Formigal or Panticosa: Astún and Candanchú to the west, the valley floor. */
function isInDomain(lon, lat) {
  return lon > -0.47 && lon < -0.25 && lat > 42.688 && lat < 42.812;
}

export default {
  id: 'formigal-panticosa',
  name: 'Formigal-Panticosa',
  region: 'Valle de Tena · Pirineo de Huesca',
  blurb: 'Los cuatro valles de Formigal y el sector de Panticosa, con Sextas como punto de partida.',

  // ---- Data scripts ----
  /** Elevation and imagery provider: a folder of scripts/sources. */
  source: 'ign-es',
  // Formigal and Panticosa with the Tena valley between them. Astún and Candanchú stay out, to the west.
  area: { west: -0.47, east: -0.235, south: 42.675, north: 42.815 },
  // The ski domain gets sharper imagery.
  detailArea: { west: -0.445, east: -0.355, south: 42.745, north: 42.802 },
  /** Place labels shown on the map. */
  places: [
    { name: 'Formigal', lon: -0.3625, lat: 42.7745 },
    { name: 'Sextas', lon: -0.3705, lat: 42.774 },
    { name: 'Anayet', lon: -0.412, lat: 42.7795 },
    { name: 'Portalet', lon: -0.4205, lat: 42.7965 },
    { name: 'Sallent de Gállego', lon: -0.3341, lat: 42.7712 },
    { name: 'Lanuza', lon: -0.3155, lat: 42.7562 },
    { name: 'Escarrilla', lon: -0.3121, lat: 42.7355 },
    { name: 'Panticosa', lon: -0.2844, lat: 42.7237 },
    { name: 'El Pueyo de Jaca', lon: -0.2999, lat: 42.7192 },
    { name: 'Tramacastilla de Tena', lon: -0.3162, lat: 42.7139 },
    { name: 'Hoz de Jaca', lon: -0.3061, lat: 42.6911 },
  ],
  zoneOf,
  isInDomain,

  // ---- App ----
  /** Sectors in list order. */
  zoneOrder: ['Sextas', 'Sarrios', 'Anayet', 'Portalet', 'Panticosa'],
  // Home: seen from the east, over the village, looking up the four valleys.
  home: { place: 'Formigal', offset: [-2500, 600], azimuth: Math.PI / 2 },
  overview: { anchor: 'origin', offset: [0, 0], distance: 24000, azimuth: Math.PI / 2 },
  maxDistance: 40000,
  /** Point used for the sun position. */
  sunSite: { lon: -0.3705, lat: 42.774 },
  terrainCredit: 'Relieve y ortofoto © IGN España (CC BY 4.0, scne.es)',
  /** The resort's own snow report, read by scripts/live and shipped with the site. */
  liveResorts: [{ slug: 'formigal-panticosa', source: 'aramon', zones: ['Sextas', 'Sarrios', 'Anayet', 'Portalet', 'Panticosa'], counted: true }],
  liveCredit: 'Estado de pistas: parte de nieve de Aramón (aramon.com)',
  liveNote: 'Estado de pistas: parte de nieve de Aramón (aramon.com); se consulta cada hora durante el día.',
  /** Points with a weather forecast. The first one feeds the summary pill. */
  weatherSites: [
    { id: 'sextas', name: 'Formigal · Sextas', lon: -0.3705, lat: 42.774, ele: 1550 },
    { id: 'tres-hombres', name: 'Tres Hombres', lon: -0.395, lat: 42.754, ele: 2250 },
    { id: 'anayet', name: 'Anayet', lon: -0.412, lat: 42.7795, ele: 1750 },
    { id: 'portalet', name: 'Portalet', lon: -0.4205, lat: 42.7965, ele: 1790 },
    { id: 'panticosa', name: 'Panticosa', lon: -0.2844, lat: 42.7237, ele: 1180 },
    { id: 'petrosos', name: 'Panticosa · Petrosos', lon: -0.2745, lat: 42.7035, ele: 1890 },
  ],
  features: { friends: true },
};
