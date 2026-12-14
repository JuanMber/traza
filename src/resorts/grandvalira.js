// Everything that is specific to Grandvalira: what the data scripts download and how the app
// presents it. Pure data and functions, so both the scripts (Node) and the app can import it.

/**
 * Approximate sector of a point. The resort is a chain of valleys along the Valira d'Orient:
 * Canillo, El Tarter and Soldeu on the north side, Encamp and Grau Roig behind them, and the
 * Pas de la Casa beyond the Envalira pass. A geometric rule of thumb, not the official boundary.
 */
function zoneOf(lon, lat) {
  if (lon > 1.712) return 'Pas de la Casa';
  if (lat < 42.548) return lon < 1.675 ? 'Encamp' : 'Grau Roig';
  if (lon < 1.636) return 'Canillo';
  if (lon < 1.655) return 'El Tarter';
  return lon < 1.695 ? 'Soldeu' : 'Grau Roig';
}

/** False for what is not Grandvalira: Porté-Puymorens to the east, the valley towns to the west. */
function isInDomain(lon, lat) {
  return lon > 1.595 && lon < 1.748 && lat > 42.512 && lat < 42.586;
}

const ZONES = ['Soldeu', 'El Tarter', 'Canillo', 'Encamp', 'Grau Roig', 'Pas de la Casa'];

export default {
  id: 'grandvalira',
  name: 'Grandvalira',
  region: 'Andorra · Pirineos',
  blurb: 'De Encamp y Canillo al Pas de la Casa, pasando por El Tarter, Soldeu y Grau Roig.',

  // ---- Data scripts ----
  /** Elevation and imagery provider: a folder of scripts/sources. */
  source: 'andorra',
  // The whole chain of sectors, from Encamp to the Pas de la Casa. Porté-Puymorens stays out, to the east.
  area: { west: 1.575, east: 1.76, south: 42.502, north: 42.595 },
  // Kept for the data scripts; this provider has a single level of detail.
  detailArea: { west: 1.6, east: 1.745, south: 42.515, north: 42.584 },
  /** Place labels shown on the map. */
  places: [
    { name: 'Soldeu', lon: 1.6678, lat: 42.5768 },
    { name: 'El Tarter', lon: 1.6497, lat: 42.5803 },
    { name: 'Canillo', lon: 1.5978, lat: 42.5668 },
    { name: 'Encamp', lon: 1.5836, lat: 42.536 },
    { name: 'Grau Roig', lon: 1.7018, lat: 42.5369 },
    { name: 'Pas de la Casa', lon: 1.7335, lat: 42.5447 },
    { name: 'Bordes d\'Envalira', lon: 1.6849, lat: 42.56 },
    { name: 'Ransol', lon: 1.6375, lat: 42.5817 },
  ],
  zoneOf,
  isInDomain,

  // ---- App ----
  /** Sectors in list order. */
  zoneOrder: ZONES,
  // Home: seen from the north, over the village, looking up the pistes.
  home: { place: 'Soldeu', offset: [-300, 1900], azimuth: Math.PI },
  overview: { anchor: 'origin', offset: [0, 0], distance: 22000, azimuth: Math.PI },
  maxDistance: 40000,
  /** Point used for the sun position. */
  sunSite: { lon: 1.6678, lat: 42.5768 },
  terrainCredit: 'Relieve © IGN España (CC BY 4.0, scne.es) · Imagen: Sentinel-2 cloudless 2016, EOX (CC BY 4.0)',
  /** The resort's own page with the state of pistes and lifts, read by scripts/live and shipped with the site. */
  liveResorts: [{ slug: 'grandvalira', source: 'grandvalira-resorts', url: 'https://www.grandvalira.com/es/estacion/estado-pistas', zones: ZONES, counted: true }],
  liveCredit: 'Estado de pistas: grandvalira.com',
  liveNote: 'Estado de pistas: web de la estación (grandvalira.com); se consulta cada hora durante el día.',
  /** Points with a weather forecast. The first one feeds the summary pill. */
  weatherSites: [
    { id: 'soldeu', name: 'Soldeu', lon: 1.6678, lat: 42.5768, ele: 1710 },
    { id: 'espiolets', name: 'Soldeu · Espiolets', lon: 1.663, lat: 42.563, ele: 2250 },
    { id: 'tarter', name: 'El Tarter', lon: 1.6497, lat: 42.5803, ele: 1710 },
    { id: 'forn', name: 'Canillo · El Forn', lon: 1.616, lat: 42.555, ele: 2000 },
    { id: 'cortals', name: 'Encamp · Cortals', lon: 1.659, lat: 42.543, ele: 2500 },
    { id: 'grau-roig', name: 'Grau Roig', lon: 1.7018, lat: 42.5369, ele: 2120 },
    { id: 'pas', name: 'Pas de la Casa', lon: 1.7335, lat: 42.5447, ele: 2100 },
  ],
  features: { friends: true },
};
