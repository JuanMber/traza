// Everything that is specific to Cerler: what the data scripts download and how the app
// presents it. Pure data and functions, so both the scripts (Node) and the app can import it.

/**
 * Approximate sector of a point: Cerler above the village, the Ampriu bowl behind the Gallinero
 * ridge and Castanesa beyond it. A geometric rule of thumb, not the official sector boundary.
 */
function zoneOf(lon) {
  if (lon > 0.585) return 'Castanesa';
  if (lon > 0.553) return 'Ampriu';
  return 'Cerler';
}

/** False outside the Cerler ski area. */
function isInDomain(lon, lat) {
  return lon > 0.525 && lon < 0.615 && lat > 42.535 && lat < 42.602;
}

export default {
  id: 'cerler',
  name: 'Cerler',
  region: 'Valle de Benasque · Pirineo de Huesca',
  blurb: 'De Cerler a Castanesa pasando por el Ampriu, bajo el pico Gallinero.',

  // ---- Data scripts ----
  /** Elevation and imagery provider: a folder of scripts/sources. */
  source: 'ign-es',
  // Cerler and the head of the Benasque valley, with Benasque in the north-west corner.
  area: { west: 0.5, east: 0.625, south: 42.525, north: 42.615 },
  // The ski domain gets sharper imagery.
  detailArea: { west: 0.528, east: 0.608, south: 42.54, north: 42.598 },
  /** Place labels shown on the map. */
  places: [
    { name: 'Cerler', lon: 0.5405, lat: 42.5905 },
    { name: 'Ampriu', lon: 0.5665, lat: 42.5605 },
    { name: 'Benasque', lon: 0.5237, lat: 42.6053 },
    { name: 'Anciles', lon: 0.5096, lat: 42.5908 },
  ],
  zoneOf,
  isInDomain,

  // ---- App ----
  /** Sectors in list order. */
  zoneOrder: ['Cerler', 'Ampriu', 'Castanesa'],
  // Home: seen from the north, over the village, looking up to the Gallinero.
  home: { place: 'Cerler', offset: [700, 2400], azimuth: Math.PI },
  overview: { anchor: 'home', offset: [2200, 3300], distance: 13000, azimuth: Math.PI },
  maxDistance: 24000,
  /** Point used for the sun position. */
  sunSite: { lon: 0.5405, lat: 42.5905 },
  terrainCredit: 'Relieve y ortofoto © IGN España (CC BY 4.0, scne.es)',
  /** The resort's own snow report, read by scripts/live and shipped with the site. */
  liveResorts: [{ slug: 'cerler', source: 'aramon', zones: ['Cerler', 'Ampriu', 'Castanesa'], counted: true }],
  liveCredit: 'Estado de pistas: parte de nieve de Aramón (aramon.com)',
  liveNote: 'Estado de pistas: parte de nieve de Aramón (aramon.com); se consulta cada hora durante el día.',
  /** Points with a weather forecast. The first one feeds the summary pill. */
  weatherSites: [
    { id: 'cerler-1500', name: 'Cerler 1500', lon: 0.5405, lat: 42.5905, ele: 1500 },
    { id: 'cota-2000', name: 'Cota 2000', lon: 0.542, lat: 42.567, ele: 2000 },
    { id: 'gallinero', name: 'Gallinero', lon: 0.5575, lat: 42.5445, ele: 2630 },
    { id: 'ampriu', name: 'Ampriu', lon: 0.5665, lat: 42.5605, ele: 1900 },
    { id: 'castanesa', name: 'Castanesa', lon: 0.598, lat: 42.551, ele: 2100 },
  ],
  features: { friends: true },
};
