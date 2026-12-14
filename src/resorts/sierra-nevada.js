// Everything that is specific to Sierra Nevada: what the data scripts download and how the app
// presents it. Pure data and functions, so both the scripts (Node) and the app can import it.

/**
 * Approximate sector of a point, around the Borreguiles bowl: the Veleta and the Laguna de las
 * Yeguas above it, the Loma de Dílar to the west, and the Parador and Río slopes that go down
 * to Pradollano. A geometric rule of thumb, not the official sector boundary.
 */
function zoneOf(lon, lat) {
  if (lon > -3.386 && lat < 37.066) return 'Laguna';
  if (lon > -3.386 && lat < 37.08) return 'Veleta';
  if (lon < -3.391 && lat < 37.08) return 'Loma de Dílar';
  if (lat > 37.084 && lon > -3.397) return 'Parador';
  if (lat > 37.078) return 'Río';
  return 'Borreguiles';
}

/** False outside the Sierra Nevada ski area. */
function isInDomain(lon, lat) {
  return lon > -3.42 && lon < -3.36 && lat > 37.045 && lat < 37.1;
}

export default {
  id: 'sierra-nevada',
  name: 'Sierra Nevada',
  region: 'Granada · Cordillera Penibética',
  blurb: 'De Pradollano al Veleta, con la Laguna de las Yeguas y la Loma de Dílar.',

  // ---- Data scripts ----
  /** Elevation and imagery provider: a folder of scripts/sources. */
  source: 'ign-es',
  // The ski area, from Pradollano to the Veleta summit.
  area: { west: -3.425, east: -3.355, south: 37.04, north: 37.105 },
  // The ski domain gets sharper imagery.
  detailArea: { west: -3.412, east: -3.365, south: 37.048, north: 37.097 },
  /** Place labels shown on the map. */
  places: [
    { name: 'Pradollano', lon: -3.3991, lat: 37.0943 },
    { name: 'Borreguiles', lon: -3.3895, lat: 37.0705 },
  ],
  zoneOf,
  isInDomain,

  // ---- App ----
  /** Sectors in list order. */
  zoneOrder: ['Borreguiles', 'Veleta', 'Laguna', 'Loma de Dílar', 'Parador', 'Río'],
  // Home: seen from the north, over Pradollano, looking up to the Veleta.
  home: { place: 'Pradollano', offset: [600, 1700], azimuth: Math.PI },
  overview: { anchor: 'home', offset: [800, 2300], distance: 11000, azimuth: Math.PI },
  maxDistance: 22000,
  /** Point used for the sun position. */
  sunSite: { lon: -3.3991, lat: 37.0943 },
  terrainCredit: 'Relieve y ortofoto © IGN España (CC BY 4.0, scne.es)',
  /** The resort's own snow report, read by scripts/live and shipped with the site. */
  liveResorts: [{ slug: 'sierra-nevada', source: 'sierra-nevada', zones: ['Borreguiles', 'Veleta', 'Laguna', 'Loma de Dílar', 'Parador', 'Río'], counted: true }],
  liveCredit: 'Estado de pistas: parte de nieve de Sierra Nevada (sierranevada.es)',
  liveNote: 'Estado de pistas: parte de nieve de Sierra Nevada (sierranevada.es); se consulta cada hora durante el día.',
  /** Points with a weather forecast. The first one feeds the summary pill. */
  weatherSites: [
    { id: 'pradollano', name: 'Pradollano', lon: -3.3991, lat: 37.0943, ele: 2100 },
    { id: 'borreguiles', name: 'Borreguiles', lon: -3.3895, lat: 37.0705, ele: 2650 },
    { id: 'veleta', name: 'Veleta', lon: -3.371, lat: 37.058, ele: 3300 },
    { id: 'laguna', name: 'Laguna de las Yeguas', lon: -3.381, lat: 37.057, ele: 2900 },
    { id: 'loma-dilar', name: 'Loma de Dílar', lon: -3.406, lat: 37.074, ele: 2700 },
  ],
  features: { friends: true },
};
