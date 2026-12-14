// Everything that is specific to Pal Arinsal: what the data scripts download and how the app
// presents it. Pure data and functions, so both the scripts (Node) and the app can import it.

/** Approximate sector of a point: Arinsal to the north, Pal to the south. */
function zoneOf(lon, lat) {
  return lat > 42.552 ? 'Arinsal' : 'Pal';
}

/** False outside the Pal Arinsal ski area. */
function isInDomain(lon, lat) {
  return lon > 1.438 && lon < 1.51 && lat > 42.52 && lat < 42.585;
}

const ZONES = ['Pal', 'Arinsal'];

export default {
  id: 'pal-arinsal',
  name: 'Pal Arinsal',
  region: 'La Massana · Andorra',
  blurb: 'Los sectores de Pal y Arinsal, unidos por el teleférico del Coll de la Botella.',

  // ---- Data scripts ----
  /** Elevation and imagery provider: a folder of scripts/sources. */
  source: 'andorra',
  // Both sectors and La Massana, where the gondola to Pal starts.
  area: { west: 1.425, east: 1.53, south: 42.512, north: 42.592 },
  // Kept for the data scripts; this provider has a single level of detail.
  detailArea: { west: 1.44, east: 1.505, south: 42.523, north: 42.58 },
  /** Place labels shown on the map. */
  places: [
    { name: 'Pal', lon: 1.476, lat: 42.5458 },
    { name: 'Arinsal', lon: 1.4844, lat: 42.5721 },
    { name: 'La Massana', lon: 1.5164, lat: 42.5442 },
    { name: 'La Caubella', lon: 1.49, lat: 42.536 },
    { name: 'Coll de la Botella', lon: 1.453, lat: 42.54 },
    { name: 'Erts', lon: 1.4966, lat: 42.5615 },
  ],
  zoneOf,
  isInDomain,

  // ---- App ----
  /** Sectors in list order. */
  zoneOrder: ZONES,
  // Home: seen from the east, over La Caubella, looking up the Pal pistes.
  home: { place: 'La Caubella', offset: [-1500, -300], azimuth: Math.PI / 2 },
  overview: { anchor: 'origin', offset: [0, 0], distance: 13000, azimuth: Math.PI / 2 },
  maxDistance: 24000,
  /** Point used for the sun position. */
  sunSite: { lon: 1.49, lat: 42.536 },
  terrainCredit: 'Relieve © IGN España (CC BY 4.0, scne.es) · Imagen: Sentinel-2 cloudless 2016, EOX (CC BY 4.0)',
  /** The resort's own page with the state of pistes and lifts, read by scripts/live and shipped with the site. */
  liveResorts: [{ slug: 'pal-arinsal', source: 'grandvalira-resorts', url: 'https://www.palarinsal.com/es/estacion/parte-nieve', zones: ZONES, counted: true }],
  liveCredit: 'Estado de pistas: palarinsal.com',
  liveNote: 'Estado de pistas: web de la estación (palarinsal.com); se consulta cada hora durante el día.',
  /** Points with a weather forecast. The first one feeds the summary pill. */
  weatherSites: [
    { id: 'caubella', name: 'Pal · La Caubella', lon: 1.49, lat: 42.536, ele: 1900 },
    { id: 'cubil', name: 'Pal · Pic del Cubil', lon: 1.458, lat: 42.529, ele: 2360 },
    { id: 'arinsal', name: 'Arinsal', lon: 1.475, lat: 42.575, ele: 1550 },
    { id: 'comallempla', name: 'Arinsal · Comallempla', lon: 1.461, lat: 42.571, ele: 1950 },
    { id: 'port-negre', name: 'Arinsal · Port Negre', lon: 1.448, lat: 42.568, ele: 2560 },
  ],
  features: { friends: true },
};
