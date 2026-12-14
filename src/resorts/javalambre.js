// Everything that is specific to Javalambre: what the data scripts download and how the app
// presents it. Pure data and functions, so both the scripts (Node) and the app can import it.

/** Approximate sector of a point: Lapiaz to the west, Sabina to the east. */
function zoneOf(lon) {
  return lon < -1.022 ? 'Lapiaz' : 'Sabina';
}

/** False outside the Javalambre ski area. */
function isInDomain(lon, lat) {
  return lon > -1.045 && lon < -1.005 && lat > 40.098 && lat < 40.122;
}

export default {
  id: 'javalambre',
  name: 'Javalambre',
  region: 'Sierra de Javalambre · Teruel',
  blurb: 'Los sectores de Sabina y Lapiaz, bajo el pico de Javalambre.',

  // ---- Data scripts ----
  /** Elevation and imagery provider: a folder of scripts/sources. */
  source: 'ign-es',
  // The two sectors of the resort and the summit of Javalambre to the south.
  area: { west: -1.055, east: -0.995, south: 40.088, north: 40.13 },
  // The ski domain gets sharper imagery.
  detailArea: { west: -1.04, east: -1.01, south: 40.1, north: 40.119 },
  /** Place labels shown on the map. */
  places: [
    { name: 'Sabina', lon: -1.0185, lat: 40.1142 },
    { name: 'Lapiaz', lon: -1.0245, lat: 40.111 },
  ],
  zoneOf,
  isInDomain,

  // ---- App ----
  /** Sectors in list order. */
  zoneOrder: ['Sabina', 'Lapiaz'],
  // Home: seen from the north, over the Sabina base, looking up to the summit.
  home: { place: 'Sabina', offset: [-500, 400], azimuth: Math.PI },
  overview: { anchor: 'home', offset: [-600, 500], distance: 6000, azimuth: Math.PI },
  maxDistance: 14000,
  /** Point used for the sun position. */
  sunSite: { lon: -1.0185, lat: 40.1142 },
  terrainCredit: 'Relieve y ortofoto © IGN España (CC BY 4.0, scne.es)',
  /** The resort's own snow report, read by scripts/live and shipped with the site. */
  liveResorts: [{ slug: 'javalambre', source: 'aramon', zones: ['Sabina', 'Lapiaz'], counted: true }],
  liveCredit: 'Estado de pistas: parte de nieve de Aramón (aramon.com)',
  liveNote: 'Estado de pistas: parte de nieve de Aramón (aramon.com); se consulta cada hora durante el día.',
  /** Points with a weather forecast. The first one feeds the summary pill. */
  weatherSites: [
    { id: 'sabina', name: 'Sabina', lon: -1.0185, lat: 40.1142, ele: 1650 },
    { id: 'lapiaz', name: 'Lapiaz', lon: -1.0245, lat: 40.111, ele: 1750 },
    { id: 'cima', name: 'Javalambre · cima', lon: -1.0275, lat: 40.1055, ele: 2000 },
  ],
  features: { friends: true },
};
