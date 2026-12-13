// "Cómo llegar": the recommended way to a place, as a short list of steps and a line on the map.
import { closedKeys } from '../lib/live.js';
import { buildRouteGraph, canReach, findRoute } from '../lib/route.js';
import { formatDuration, routeSteps } from '../lib/route-steps.js';
import { LIFT_COLOR, PISTE_COLORS } from '../scene/features.js';
import { featureTitle, findFeature } from './card.js';
import { DIFFICULTY_LABELS, LIFT_LABELS } from './catalog.js';
import { el, formatLength } from './dom.js';

const MAX_DIFF_KEY = 'ruta-dificultad';
// Off-piste itineraries are left out unless the skier asks for them.
const MAX_DIFFS = [
  { id: 'blue', label: 'Azul' },
  { id: 'red', label: 'Roja' },
  { id: 'black', label: 'Negra' },
  { id: 'freeride', label: 'Todo' },
];
const DEFAULT_MAX_DIFF = 'black';
const REROUTE_M = 40; // a moving skier gets a new route only after this many metres
const ME = 'me';
const MOBILE_QUERY = '(max-width: 760px)';
const MOBILE_PANEL_SHARE = 0.5; // on phones the panel covers about the lower half of the map

function readMaxDiff() {
  try {
    const saved = localStorage.getItem(MAX_DIFF_KEY);
    return MAX_DIFFS.some((option) => option.id === saved) ? saved : DEFAULT_MAX_DIFF;
  } catch {
    return DEFAULT_MAX_DIFF;
  }
}

function saveMaxDiff(value) {
  try {
    localStorage.setItem(MAX_DIFF_KEY, value);
  } catch {
    // Private mode: the choice lasts for this visit only.
  }
}

function stepTexts(step) {
  const time = formatDuration(step.seconds);
  if (step.kind === 'walk') return { title: `Camina ${formatLength(step.metres)}`, detail: time };
  if (step.kind === 'lift') {
    const verb = step.down ? 'Baja' : 'Sube';
    return { title: `${verb} en ${step.name ?? 'el remonte'}`, detail: `${LIFT_LABELS[step.type] ?? 'Remonte'} · ${time}` };
  }
  const detail = `${DIFFICULTY_LABELS[step.diff]} · ${formatLength(step.metres)} · ${time}`;
  return { title: `Baja por ${step.name ?? 'pista sin nombre'}`, detail };
}

function stepItem(step, onStep) {
  const { title, detail } = stepTexts(step);
  const color = step.kind === 'piste' ? PISTE_COLORS[step.diff] : step.kind === 'lift' ? LIFT_COLOR : 'transparent';
  const texts = [el('strong', { text: title }), el('span', { text: detail })];
  const body =
    step.kind === 'walk'
      ? el('div', { className: 'route__step-body' }, texts)
      : el('button', { className: 'route__step-body', type: 'button', onClick: () => onStep(step) }, texts);
  return el('li', { className: `route__step route__step--${step.kind}`, style: { '--step-color': color } }, [body]);
}

/**
 * @param {object} options
 * @param {HTMLElement} options.root
 * @param {object} options.data map data
 * @param {object} options.store app store (reads `me`, `locating`, `live`, `selected`)
 * @param {object} options.view map view (`setRoute`, `flyToFeatures`)
 */
export function createRoute({ root, data, store, view }) {
  let state = { to: null, from: null, maxDiff: readMaxDiff() };
  let graph = null;
  let computedAt = null; // GPS position the current route was computed from
  let shownFor = ''; // origin and destination the map was last framed for
  let drawn = ''; // what the panel shows now: an unchanged route is not rebuilt under the reader's finger
  const graphOf = () => (graph ??= buildRouteGraph(data, (x, z) => data.heightmap.sample(x, z)));
  const origins = () => data.places.filter((place) => canReach(graphOf(), place));
  const isFeature = (endpoint) => Boolean(endpoint?.kind);

  /** What findRoute needs for one end: a piste or lift by id, or a bare point. */
  function placeOf(endpoint) {
    if (endpoint === ME) return store.get().me;
    if (!isFeature(endpoint)) return endpoint;
    if (endpoint.kind === 'piste' || endpoint.kind === 'lift') return endpoint;
    return findFeature(data, endpoint);
  }

  function nameOf(endpoint) {
    if (endpoint === ME) return 'Mi ubicación';
    if (!isFeature(endpoint)) return endpoint.name;
    return featureTitle(findFeature(data, endpoint), endpoint.kind);
  }

  function compute() {
    const from = state.from && placeOf(state.from);
    if (!state.to || !from) return null;
    computedAt = state.from === ME ? from : null;
    const closed = closedKeys(store.get().live);
    return findRoute(graphOf(), { from, to: placeOf(state.to), closed, maxDiff: state.maxDiff }, data.pistes);
  }

  const originChooser = () =>
    el('div', { className: 'route__origin' }, [
      el('p', { className: 'route__ask', text: '¿Desde dónde sales?' }),
      el('div', { className: 'chips' }, [
        el('button', { className: 'chip chip--zone', type: 'button', text: 'Mi ubicación', onClick: () => setOrigin(ME) }),
        ...origins().map((place) =>
          el('button', { className: 'chip', type: 'button', text: place.name, onClick: () => setOrigin(place) }),
        ),
      ]),
      el('p', { className: 'route__hint', text: 'O toca en el mapa la pista, el remonte o el sitio donde estás.' }),
    ]);

  const originLine = () =>
    el('p', { className: 'route__from' }, [
      el('span', { text: `Desde: ${nameOf(state.from)}` }),
      el('button', { className: 'card__link card__link--button', type: 'button', text: 'Cambiar', onClick: () => setOrigin(null) }),
    ]);

  const difficultyPicker = () =>
    el('div', { className: 'route__diff' }, [
      el('span', { text: 'Pistas hasta' }),
      el(
        'div',
        { className: 'route__diff-options', role: 'group', 'aria-label': 'Dificultad máxima' },
        MAX_DIFFS.map(({ id, label }) =>
          el('button', { type: 'button', text: label, 'aria-pressed': String(state.maxDiff === id), onClick: () => setMaxDiff(id) }),
        ),
      ),
    ]);

  function resultParts(route) {
    if (state.from === ME && !store.get().me) return [el('p', { className: 'route__note', text: 'Buscando tu posición…' })];
    if (!route) {
      const text = 'No encuentro un camino con lo que hay abierto. Prueba a admitir pistas más difíciles o cambia la salida.';
      return [el('p', { className: 'route__note', text })];
    }
    if (route.legs.length === 0) return [el('p', { className: 'route__note', text: 'Ya estás ahí.' })];
    const onStep = (step) => view.flyToFeatures([`${step.kind}:${step.id}`]);
    const bulletin = store.get().live ? 'Evita lo que el parte da por cerrado.' : 'Sin parte de pistas: comprueba que esté todo abierto.';
    return [
      el('p', { className: 'route__total' }, [
        el('strong', { text: formatDuration(route.seconds) }),
        el('span', { text: formatLength(route.metres) }),
      ]),
      el('ol', { className: 'route__steps' }, routeSteps(route.legs, data).map((step) => stepItem(step, onStep))),
      el('p', { className: 'route__note', text: `Tiempos orientativos, sin colas. ${bulletin}` }),
    ];
  }

  function render() {
    const { to, from } = state;
    // A card opened on top (to look at a lift, say) hides the steps; the line stays on the map.
    root.hidden = !to || Boolean(store.get().selected);
    if (!to) {
      drawn = '';
      root.replaceChildren();
      view.setRoute(null);
      return;
    }
    const route = compute();
    const key = `${JSON.stringify(to)}>${JSON.stringify(from)}`;
    const coveredBelow = window.matchMedia(MOBILE_QUERY).matches ? MOBILE_PANEL_SHARE : 0;
    view.setRoute(route?.legs ?? null, { fly: Boolean(route) && key !== shownFor, coveredBelow });
    if (route) shownFor = key;
    const legs = route?.legs.map((leg) => `${leg.kind}:${leg.id}`) ?? null;
    const minutes = route ? Math.round(route.seconds / 60) : null;
    const signature = JSON.stringify([key, state.maxDiff, legs, minutes, Boolean(store.get().me), Boolean(store.get().live)]);
    if (signature === drawn) return;
    drawn = signature;
    root.replaceChildren(
      el('div', { className: 'card__head' }, [
        el('div', {}, [
          el('p', { className: 'eyebrow', text: 'Cómo llegar' }),
          el('h2', { className: 'card__title', text: nameOf(to) }),
        ]),
        el('button', { className: 'icon-button', type: 'button', 'aria-label': 'Cerrar ruta', text: '×', onClick: close }),
      ]),
      from ? originLine() : originChooser(),
      difficultyPicker(),
      ...(from ? resultParts(route) : []),
    );
  }

  function update(patch) {
    state = { ...state, ...patch };
    render();
  }

  function setOrigin(from) {
    if (from === ME && !store.get().locating) store.set({ locating: true });
    update({ from });
  }

  function setMaxDiff(maxDiff) {
    saveMaxDiff(maxDiff);
    update({ maxDiff });
  }

  function close() {
    shownFor = '';
    update({ to: null });
  }

  store.subscribe((current, previous) => {
    if (!state.to) return;
    // The GPS was refused or left the map: ask again where the skier is.
    if (state.from === ME && previous.locating && !current.locating) return update({ from: null });
    const moved =
      state.from === ME &&
      current.me !== previous.me &&
      current.me &&
      (!computedAt || Math.hypot(current.me.x - computedAt.x, current.me.z - computedAt.z) >= REROUTE_M);
    if (moved || current.live !== previous.live || Boolean(current.selected) !== Boolean(previous.selected)) render();
  });

  return {
    /** Opens the route to a feature, from the GPS position when there is one. */
    open(to) {
      const keepsOrigin = state.from && (state.from !== ME || store.get().locating);
      const from = store.get().me ? ME : keepsOrigin ? state.from : null;
      state = { ...state, to, from };
      // Closing the card re-renders through the subscription; without a card open, do it here.
      if (store.get().selected) store.set({ selected: null });
      else render();
    },
    /** While the panel asks where the skier is, a place picked on the map or a list answers it. */
    offerOrigin(selection) {
      if (!state.to || state.from) return false;
      setOrigin(selection);
      return true;
    },
    close,
  };
}
