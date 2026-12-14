// Everything that is specific to Les 3 Vallées: what the data scripts download and how the app
// presents it. Pure data and functions, so both the scripts (Node) and the app can import it.

/**
 * Approximate sector of a point, following the main ridges of the domain.
 * It is a geometric rule of thumb, not the official lift-pass boundary.
 */
function zoneOf(lon, lat) {
  if (lat < 45.273) return 'Orelle';
  const courchevelLimit = lat > 45.41 ? 6.585 : 6.605;
  if (lon > courchevelLimit && lat > 45.35) return 'Courchevel';
  const bellevilleLimit = lat > 45.355 ? 6.548 : 6.556;
  const isLaMasse = lon < 6.535 && lat > 45.28;
  if (isLaMasse || (lon < bellevilleLimit && lat > 45.312)) {
    return lat > 45.355 ? 'Saint-Martin' : 'Les Menuires';
  }
  if (lat < 45.318) return 'Val Thorens';
  return 'Méribel';
}

/**
 * False for neighbouring resorts that fall inside the map rectangle: the
 * Maurienne ones south of the Orelle ridge (La Norma, Valmeinier) and
 * Champagny in the north-east corner.
 */
function isInDomain(lon, lat) {
  if (lat < 45.273) return lon > 6.548 && lon < 6.63;
  return !(lat > 45.45 && lon > 6.66);
}

export default {
  id: '3-vallees',
  name: 'Les 3 Vallées',
  region: 'Saboya · Alpes franceses',
  blurb: 'De Courchevel a Orelle, con Val Thorens como punto de partida.',

  // ---- Data scripts ----
  /** Elevation and imagery provider: a folder of scripts/sources. */
  source: 'ign-fr',
  // Les 3 Vallées, from Brides-les-Bains (north) to Orelle (south).
  area: { west: 6.462, east: 6.7, south: 45.2, north: 45.47 },
  // Val Thorens + Orelle get sharper imagery.
  detailArea: { west: 6.53, east: 6.635, south: 45.215, north: 45.335 },
  /** Resort labels shown on the map. */
  places: [
    { name: 'Val Thorens', lon: 6.58, lat: 45.298 },
    { name: 'Les Menuires', lon: 6.538, lat: 45.324 },
    { name: 'Saint-Martin-de-Belleville', lon: 6.505, lat: 45.381 },
    { name: 'Méribel', lon: 6.566, lat: 45.397 },
    { name: 'Méribel-Mottaret', lon: 6.583, lat: 45.37 },
    { name: 'Brides-les-Bains', lon: 6.567, lat: 45.453 },
    { name: 'La Tania', lon: 6.594, lat: 45.432 },
    { name: 'Courchevel 1850', lon: 6.634, lat: 45.415 },
    { name: 'Courchevel Moriond', lon: 6.651, lat: 45.411 },
    { name: 'Courchevel Le Praz', lon: 6.626, lat: 45.437 },
    { name: 'Orelle', lon: 6.557, lat: 45.212 },
  ],
  zoneOf,
  isInDomain,

  // ---- App ----
  /** Sectors in list order. Val Thorens first: it is the home resort of this map. */
  zoneOrder: ['Val Thorens', 'Orelle', 'Les Menuires', 'Saint-Martin', 'Méribel', 'Courchevel'],
  // Home: seen from the north, looking up the valley towards the glaciers.
  home: { place: 'Val Thorens', offset: [0, -600], azimuth: Math.PI },
  overview: { anchor: 'origin', offset: [0, 0], distance: 33000, azimuth: Math.PI },
  maxDistance: 52000,
  /** Point used for the sun position. */
  sunSite: { lon: 6.58, lat: 45.298 },
  terrainCredit: 'Relieve y ortofoto © IGN France',
  /**
   * Resort bulletins (open-piste slugs) and the map zones each one covers.
   * `counted: false` keeps a bulletin out of the totals when another one already includes it.
   */
  liveCredit: 'Estado: open-piste (CC BY 4.0)',
  liveNote: 'Estado de pistas: open-piste (CC BY 4.0), a partir de los partes de Lumiplan; se actualiza unas 4 veces al día.',
  liveResorts: [
    { slug: 'val-thorens', zones: ['Val Thorens', 'Orelle'], counted: true },
    { slug: 'orelle', zones: ['Orelle', 'Val Thorens'], counted: false },
    { slug: 'les-menuires', zones: ['Les Menuires', 'Saint-Martin'], counted: true },
    { slug: 'meribel-alpina', zones: ['Méribel'], counted: true },
    { slug: 'meribel-mottaret', zones: ['Méribel'], counted: true },
    { slug: 'courchevel', zones: ['Courchevel'], counted: true },
  ],
  /** Points with a weather forecast. The first one feeds the summary pill. */
  weatherSites: [
    { id: 'val-thorens', name: 'Val Thorens', lon: 6.58, lat: 45.298, ele: 2300 },
    { id: 'cime-caron', name: 'Cime Caron', lon: 6.566, lat: 45.264, ele: 3200 },
    { id: 'les-menuires', name: 'Les Menuires', lon: 6.538, lat: 45.324, ele: 1850 },
    { id: 'meribel', name: 'Méribel', lon: 6.566, lat: 45.397, ele: 1450 },
    { id: 'courchevel', name: 'Courchevel 1850', lon: 6.634, lat: 45.415, ele: 1850 },
  ],
  /**
   * The group's usual meeting place: the sun loungers of the Hôtel Marielle in Val Thorens,
   * by the mini club. The map has no feature for it, so it is given by coordinates
   * (30 m from the hotel of OpenStreetMap towards the piste below it; approximate).
   */
  meetingPoint: { name: 'Hamacas del Hotel Marielle', lon: 6.580105, lat: 45.295923 },
  // Groups are shared by every resort: only administrators create them (database.rules.json).
  features: { friends: true },
};
