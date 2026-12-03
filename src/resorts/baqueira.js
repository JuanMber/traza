// Everything that is specific to Baqueira Beret: what the data scripts download and how the app
// presents it. Pure data and functions, so both the scripts (Node) and the app can import it.

/**
 * Approximate sector of a point, following the main ridges of the domain:
 * Beret on the northern plateau, Baciver under the Tuc de Vacivèr, Bonaigua
 * on the Pallars side of the pass, and Baqueira in between.
 * It is a geometric rule of thumb, not the official sector boundary.
 */
function zoneOf(lon, lat) {
  if (lat > 42.714) return 'Beret';
  if (lat < 42.685 && lon > 0.963) return 'Bonaigua';
  if (lon > 0.979 && lat > 42.695) return 'Baciver';
  return 'Baqueira';
}

/** False for slopes outside the Baqueira Beret domain (village sledging runs, etc.). */
function isInDomain(lon, lat) {
  return lon > 0.915 && lon < 1.02 && lat > 42.64 && lat < 42.745;
}

export default {
  id: 'baqueira',
  name: 'Baqueira Beret',
  region: "Val d'Aran · Pirineo de Lleida",
  blurb: 'De Beret a la Bonaigua, con Baqueira 1500 como punto de partida.',

  // ---- Data scripts ----
  /** Elevation and imagery provider: a folder of scripts/sources. */
  source: 'ign-es',
  // Baqueira Beret and the upper Val d'Aran, from Arties (west) to Montgarri (north).
  // It stays south of the French border, where the Spanish IGN data ends.
  area: { west: 0.865, east: 1.04, south: 42.632, north: 42.765 },
  // The ski domain gets sharper imagery.
  detailArea: { west: 0.925, east: 1.01, south: 42.645, north: 42.742 },
  /** Place labels shown on the map. */
  places: [
    { name: 'Baqueira 1500', lon: 0.9316, lat: 42.6993 },
    { name: 'Beret 1850', lon: 0.967, lat: 42.7275 },
    { name: 'Bonaigua', lon: 0.9804, lat: 42.6636 },
    { name: 'Salardú', lon: 0.905, lat: 42.7083 },
    { name: 'Tredòs', lon: 0.9159, lat: 42.702 },
    { name: 'Arties', lon: 0.8721, lat: 42.7001 },
    { name: 'Gessa', lon: 0.8899, lat: 42.7058 },
    { name: 'Unha', lon: 0.9021, lat: 42.7102 },
    { name: 'Bagergue', lon: 0.9162, lat: 42.7191 },
    { name: 'Montgarri', lon: 1.004, lat: 42.7604 },
  ],
  zoneOf,
  isInDomain,

  // ---- App ----
  /** Sectors in list order. Baqueira first: the village at 1500 m is the home of this map. */
  zoneOrder: ['Baqueira', 'Beret', 'Baciver', 'Bonaigua'],
  // Home: seen from the Val d'Aran (west), Beret on the left, Bonaigua on the right.
  home: { place: 'Baqueira 1500', offset: [2600, 0], azimuth: -Math.PI / 2 },
  // The ski domain lies about 2.5 km east and 0.7 km south of the village.
  overview: { anchor: 'home', offset: [2500, 700], distance: 17000, azimuth: Math.PI },
  maxDistance: 32000,
  /** Point used for the sun position. */
  sunSite: { lon: 0.9316, lat: 42.6993 },
  terrainCredit: 'Relieve y ortofoto © IGN España (CC BY 4.0, scne.es)',
  /** open-piste does not cover Baqueira Beret, so there are no live piste or lift states. */
  liveResorts: [],
  /** Points with a weather forecast. The first one feeds the summary pill. */
  weatherSites: [
    { id: 'baqueira-1500', name: 'Baqueira 1500', lon: 0.9316, lat: 42.6993, ele: 1500 },
    { id: 'cap-de-vaqueira', name: 'Cap de Vaquèira', lon: 0.9757, lat: 42.6923, ele: 2470 },
    { id: 'beret', name: 'Beret 1850', lon: 0.967, lat: 42.7275, ele: 1850 },
    { id: 'baciver', name: 'Baciver (Saumet)', lon: 0.9783, lat: 42.7097, ele: 2380 },
    { id: 'bonaigua', name: 'Bonaigua', lon: 0.9804, lat: 42.6636, ele: 2072 },
  ],
  /**
   * The group's usual meeting place, highlighted on the map and in "Amigos".
   * OpenStreetMap spells it "Möet", so it is found by part of the name and shown as `name`.
   */
  meetingPoint: { kind: 'food', match: 'winter lounge', name: 'Moët Winter Lounge' },
  features: { friends: true },
};
