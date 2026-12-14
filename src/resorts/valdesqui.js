// Everything that is specific to Valdesquí: what the data scripts download and how the app
// presents it. Pure data and functions, so both the scripts (Node) and the app can import it.

/** A single sector: the whole resort is one valley. */
function zoneOf() {
  return 'Valdesquí';
}

/** False outside Valdesquí: the Puerto de Navacerrada pistes lie just west of this map. */
function isInDomain(lon, lat) {
  return lon > -3.985 && lon < -3.955 && lat > 40.785 && lat < 40.81;
}

export default {
  id: 'valdesqui',
  name: 'Valdesquí',
  region: 'Sierra de Guadarrama · Madrid',
  blurb: 'El valle del Noruego, bajo la Bola del Mundo y Valdemartín.',

  // ---- Data scripts ----
  /** Elevation and imagery provider: a folder of scripts/sources. */
  source: 'ign-es',
  // The Noruego valley, from the base to the Bola del Mundo and Valdemartín.
  area: { west: -3.995, east: -3.945, south: 40.778, north: 40.815 },
  // The ski domain gets sharper imagery.
  detailArea: { west: -3.985, east: -3.958, south: 40.787, north: 40.808 },
  /** Place labels shown on the map. */
  places: [
    { name: 'Valdesquí', lon: -3.9705, lat: 40.8035 },
    { name: 'Bola del Mundo', lon: -3.9795, lat: 40.785 },
    { name: 'Valdemartín', lon: -3.964, lat: 40.791 },
  ],
  zoneOf,
  isInDomain,

  // ---- App ----
  /** Sectors in list order. */
  zoneOrder: ['Valdesquí'],
  // Home: seen from the north, over the base, looking up the valley.
  home: { place: 'Valdesquí', offset: [-100, 600], azimuth: Math.PI },
  overview: { anchor: 'home', offset: [-100, 700], distance: 6000, azimuth: Math.PI },
  maxDistance: 14000,
  /** Point used for the sun position. */
  sunSite: { lon: -3.9705, lat: 40.8035 },
  terrainCredit: 'Relieve y ortofoto © IGN España (CC BY 4.0, scne.es)',
  /** The resort's own snow report, read by scripts/live and shipped with the site. */
  liveResorts: [{ slug: 'valdesqui', source: 'valdesqui', zones: ['Valdesquí'], counted: true }],
  liveCredit: 'Estado de pistas: parte de Valdesquí (valdesqui.es)',
  liveNote: 'Estado de pistas: parte de Valdesquí (valdesqui.es); se consulta cada hora durante el día.',
  /** Points with a weather forecast. The first one feeds the summary pill. */
  weatherSites: [
    { id: 'base', name: 'Valdesquí · base', lon: -3.9705, lat: 40.8035, ele: 1860 },
    { id: 'bola', name: 'Bola del Mundo', lon: -3.9795, lat: 40.785, ele: 2260 },
    { id: 'valdemartin', name: 'Valdemartín', lon: -3.964, lat: 40.791, ele: 2270 },
  ],
  features: { friends: true },
};
