// Everything that is specific to Valdelinares: what the data scripts download and how the app
// presents it. Pure data and functions, so both the scripts (Node) and the app can import it.

/** A single sector: the whole resort fits on one hillside. */
function zoneOf() {
  return 'Valdelinares';
}

/** False outside the Valdelinares ski area. */
function isInDomain(lon, lat) {
  return lon > -0.65 && lon < -0.615 && lat > 40.37 && lat < 40.395;
}

export default {
  id: 'valdelinares',
  name: 'Valdelinares',
  region: 'Sierra de Gúdar · Teruel',
  blurb: 'La estación de la sierra de Gúdar, entre pinares a 2.000 metros.',

  // ---- Data scripts ----
  /** Elevation and imagery provider: a folder of scripts/sources. */
  source: 'ign-es',
  // The resort and the village of Valdelinares, in the Sierra de Gúdar.
  area: { west: -0.665, east: -0.598, south: 40.362, north: 40.402 },
  // The ski domain gets sharper imagery.
  detailArea: { west: -0.645, east: -0.62, south: 40.373, north: 40.392 },
  /** Place labels shown on the map. */
  places: [
    { name: 'Estación de Valdelinares', lon: -0.631, lat: 40.3862 },
    { name: 'Valdelinares', lon: -0.6059, lat: 40.3914 },
  ],
  zoneOf,
  isInDomain,

  // ---- App ----
  /** Sectors in list order. */
  zoneOrder: ['Valdelinares'],
  // Home: seen from the north, over the base, looking up the pistes.
  home: { place: 'Estación de Valdelinares', offset: [-100, 450], azimuth: Math.PI },
  overview: { anchor: 'home', offset: [0, 400], distance: 6000, azimuth: Math.PI },
  maxDistance: 14000,
  /** Point used for the sun position. */
  sunSite: { lon: -0.631, lat: 40.3862 },
  terrainCredit: 'Relieve y ortofoto © IGN España (CC BY 4.0, scne.es)',
  /** The resort's own snow report, read by scripts/live and shipped with the site. */
  liveResorts: [{ slug: 'valdelinares', source: 'aramon', zones: ['Valdelinares'], counted: true }],
  liveCredit: 'Estado de pistas: parte de nieve de Aramón (aramon.com)',
  liveNote: 'Estado de pistas: parte de nieve de Aramón (aramon.com); se consulta cada hora durante el día.',
  /** Points with a weather forecast. The first one feeds the summary pill. */
  weatherSites: [
    { id: 'base', name: 'Valdelinares · base', lon: -0.631, lat: 40.3862, ele: 1700 },
    { id: 'cima', name: 'Valdelinares · cima', lon: -0.6335, lat: 40.3795, ele: 2000 },
  ],
  features: { friends: true },
};
