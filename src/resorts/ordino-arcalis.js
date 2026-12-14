// Everything that is specific to Ordino Arcalís: what the data scripts download and how the app
// presents it. Pure data and functions, so both the scripts (Node) and the app can import it.

/** A single sector: the whole resort is one valley head. */
function zoneOf() {
  return 'Arcalís';
}

/** False outside the Ordino Arcalís ski area. */
function isInDomain(lon, lat) {
  return lon > 1.465 && lon < 1.515 && lat > 42.61 && lat < 42.645;
}

const ZONES = ['Arcalís'];

export default {
  id: 'ordino-arcalis',
  name: 'Ordino Arcalís',
  region: 'Ordino · Andorra',
  blurb: 'La estación más al norte de Andorra, entre La Coma y los lagos de Tristaina.',

  // ---- Data scripts ----
  /** Elevation and imagery provider: a folder of scripts/sources. */
  source: 'andorra',
  // The resort and El Serrat, the last village of the valley.
  area: { west: 1.452, east: 1.545, south: 42.603, north: 42.652 },
  // Kept for the data scripts; this provider has a single level of detail.
  detailArea: { west: 1.468, east: 1.512, south: 42.612, north: 42.642 },
  /** Place labels shown on the map. */
  places: [
    { name: 'Els Planells', lon: 1.499, lat: 42.627 },
    { name: 'La Coma', lon: 1.484, lat: 42.6235 },
    { name: 'El Serrat', lon: 1.5389, lat: 42.6196 },
  ],
  zoneOf,
  isInDomain,

  // ---- App ----
  /** Sectors in list order. */
  zoneOrder: ZONES,
  // Home: seen from the east, over the base, looking up to La Coma.
  home: { place: 'Els Planells', offset: [-900, 0], azimuth: Math.PI / 2 },
  overview: { anchor: 'home', offset: [-900, 0], distance: 7000, azimuth: Math.PI / 2 },
  maxDistance: 14000,
  /** Point used for the sun position. */
  sunSite: { lon: 1.499, lat: 42.627 },
  terrainCredit: 'Relieve © IGN España (CC BY 4.0, scne.es) · Imagen: Sentinel-2 cloudless 2016, EOX (CC BY 4.0)',
  /** The resort's own page with the state of pistes and lifts, read by scripts/live and shipped with the site. */
  liveResorts: [{ slug: 'ordino-arcalis', source: 'grandvalira-resorts', url: 'https://www.ordinoarcalis.com/es/estacion/estado-pistas', zones: ZONES, counted: true }],
  liveCredit: 'Estado de pistas: ordinoarcalis.com',
  liveNote: 'Estado de pistas: web de la estación (ordinoarcalis.com); se consulta cada hora durante el día.',
  /** Points with a weather forecast. The first one feeds the summary pill. */
  weatherSites: [
    { id: 'planells', name: 'Els Planells', lon: 1.499, lat: 42.627, ele: 1940 },
    { id: 'coma', name: 'La Coma', lon: 1.484, lat: 42.6235, ele: 2220 },
    { id: 'creussans', name: 'Creussans', lon: 1.479, lat: 42.635, ele: 2625 },
  ],
  features: { friends: true },
};
