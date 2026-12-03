// List panel (side panel on desktop, bottom sheet on phones): tabs, search, filters and rows.
import { statusLabel } from '../lib/live.js';
import { DIFFICULTIES } from '../lib/pistes.js';
import { SERVICE_KINDS, serviceLabel } from '../lib/services.js';
import { PISTE_COLORS, serviceColor } from '../scene/features.js';
import {
  DIFFICULTY_LABELS,
  DIFFICULTY_PLURALS,
  FOOD_LABELS,
  LIFT_LABELS,
  TABS,
  categoryCounts,
  collectionOf,
  listItems,
  pisteSummary,
  searchAll,
} from './catalog.js';
import { el, formatLength, formatMetres } from './dom.js';

function swatch(item, kind) {
  if (kind === 'lift') return el('span', { className: `swatch swatch--lift swatch--${item.type}` });
  if (kind === 'food' || kind === 'cam') return el('span', { className: `swatch swatch--${kind}` });
  if (kind === 'service') {
    return el('span', { className: 'swatch swatch--service', style: { '--swatch': serviceColor(item.kind) } });
  }
  return el('span', {
    className: `swatch swatch--${item.diff}`,
    style: { '--swatch': PISTE_COLORS[item.diff] },
    title: DIFFICULTY_LABELS[item.diff],
  });
}

// Secondary line and right-hand figure of a list row, per kind of feature.
const ROW_TEXT = {
  piste: (item) => [formatLength(item.len), `↓ ${formatMetres(item.drop)}`],
  lift: (item) => [`${LIFT_LABELS[item.type]} · ${formatLength(item.len)}`, `↑ ${formatMetres(item.drop)}`],
  food: (item) => [FOOD_LABELS[item.kind], formatMetres(item.ele)],
  service: (item) => [serviceLabel(item.kind), formatMetres(item.ele)],
  cam: (item) => [item.image ? 'Con imagen' : 'Enlace oficial', item.ele ? formatMetres(item.ele) : ''],
};

function row(item, kind, isSelected, onSelect, status) {
  const [detail, figure] = ROW_TEXT[kind](item);
  return el('li', {}, [
    el(
      'button',
      {
        className: status === 'closed' ? 'row row--closed' : 'row',
        type: 'button',
        'aria-current': isSelected ? 'true' : null,
        dataset: { key: `${kind}:${item.id}` },
        onClick: () => onSelect({ kind, id: item.id }),
      },
      [
        swatch(item, kind),
        el('span', { className: 'row__text' }, [
          el('span', { className: 'row__name', text: item.name }),
          el('span', { className: 'row__detail', text: detail }),
        ]),
        el('span', { className: 'row__side' }, [
          el('span', { className: 'row__drop', text: figure }),
          status && el('span', { className: `row__status row__status--${status}`, text: statusLabel(status, kind) }),
        ]),
      ],
    ),
  ]);
}

/** Figure beside a section title; a search that was cut short says so: "25 de 80". */
function sectionCount({ items, total = items.length }) {
  return total > items.length ? `${items.length} de ${total}` : String(total);
}

/** Line above the list: how many items, or how many results the search found. */
function countText(sections, state, isSearching) {
  const total = sections.reduce((sum, section) => sum + (section.total ?? section.items.length), 0);
  if (isSearching) return total === 0 ? 'Nada con ese nombre en la estación' : `${total} resultados en toda la estación`;
  const { noun } = TABS.find((tab) => tab.id === state.tab);
  return total === 0 ? `Sin ${noun} que coincidan` : `${total} ${noun}`;
}

/**
 * @param {HTMLElement} root
 * @param {object} data
 * @param {ReturnType<import('../store.js').createStore>} store
 * @param {{onSelect: Function, onZone: Function}} handlers
 */
export function createPanel(root, data, store, { onSelect, onZone }) {
  const summary = pisteSummary(data.pistes);
  const namedLifts = data.lifts.filter((lift) => lift.name).length;

  // Categories to browse. Picking one also leaves the search, which looks in all of them.
  const counts = categoryCounts(data);
  // A category shows while it has anything at all, so a selection always has its pill.
  const tabButtons = TABS.filter((tab) => collectionOf(data, tab.kind).length > 0).map((tab) =>
    el(
      'button',
      {
        className: 'tab',
        type: 'button',
        role: 'tab',
        onClick: () => {
          search.value = '';
          store.set({ tab: tab.id, query: '' });
        },
        dataset: { tab: tab.id },
      },
      [el('span', { text: tab.label }), el('span', { className: 'tab__count', text: String(counts[tab.id]) })],
    ),
  );
  const search = el('input', {
    className: 'search',
    type: 'search',
    placeholder: 'Buscar pistas, remontes, sitios…',
    'aria-label': 'Buscar en toda la estación',
    autocomplete: 'off',
    onInput: (event) => store.set({ query: event.target.value }),
  });
  const diffChips = DIFFICULTIES.filter((diff) => summary.counts[diff]).map((diff) =>
    el(
      'button',
      {
        className: 'chip chip--diff',
        type: 'button',
        dataset: { diff },
        style: { '--swatch': PISTE_COLORS[diff] },
        onClick: () => {
          const hidden = store.get().hiddenDiffs;
          store.set({
            hiddenDiffs: hidden.includes(diff) ? hidden.filter((d) => d !== diff) : [...hidden, diff],
          });
        },
      },
      [
        el('span', { className: `swatch swatch--${diff}` }),
        el('span', { text: DIFFICULTY_PLURALS[diff] }),
        el('span', { className: 'chip__count', text: String(summary.counts[diff]) }),
      ],
    ),
  );
  const zoneChips = [null, ...data.resort.zoneOrder].map((zone) =>
    el('button', {
      className: 'chip chip--zone',
      type: 'button',
      text: zone ?? 'Todo',
      dataset: { zone: zone ?? '' },
      onClick: () => onZone(zone),
    }),
  );
  // One chip per kind of service present in this resort; pressing one shows only that kind.
  const presentKinds = SERVICE_KINDS.filter(({ id }) => (data.services ?? []).some((service) => service.kind === id));
  const serviceChips = presentKinds.map(({ id, plural }) =>
    el('button', {
      className: 'chip chip--service',
      type: 'button',
      text: plural,
      dataset: { kind: id },
      style: { '--swatch': serviceColor(id) },
      onClick: () => store.set({ serviceKind: store.get().serviceKind === id ? null : id }),
    }),
  );
  const serviceRow = el('div', { className: 'chips chips--scroll', role: 'group', 'aria-label': 'Tipo de servicio' }, serviceChips);
  const zoneRow = el('div', { className: 'chips chips--scroll', role: 'group', 'aria-label': 'Sector' }, zoneChips);
  const diffRow = el('div', { className: 'chips chips--diff', role: 'group', 'aria-label': 'Dificultad' }, diffChips);
  const count = el('p', { className: 'panel__count', 'aria-live': 'polite' });
  const list = el('div', { className: 'list' });
  const locationLine = el('p', { className: 'panel__me', 'aria-live': 'polite', hidden: true });
  const openChip = el('button', {
    className: 'chip chip--open',
    type: 'button',
    onClick: () => store.set({ onlyOpen: !store.get().onlyOpen }),
  }, [el('span', { className: 'status-dot status-dot--open', 'aria-hidden': 'true' }), el('span', { text: 'Abiertas hoy' })]);

  root.append(
    el('header', { className: 'panel__head', dataset: { grip: '' } }, [
      el('span', { className: 'sheet__grip', 'aria-hidden': 'true' }),
      el('a', { className: 'eyebrow panel__switch', href: './', text: '‹ Cambiar de estación' }),
      el('h1', { className: 'panel__title', text: data.resort.name }),
      el('p', {
        className: 'panel__sub',
        text: `${summary.total} pistas · ${summary.km} km · ${namedLifts} remontes`,
      }),
      locationLine,
    ]),
    el('div', { className: 'panel__body sheet__scroll' }, [
      search,
      el('div', { className: 'tabs', role: 'tablist', 'aria-label': 'Categorías' }, tabButtons),
      diffRow,
      serviceRow,
      zoneRow,
      el('div', { className: 'panel__meta' }, [count, openChip]),
      list,
    ]),
  );

  function renderList(state) {
    const isSearching = state.query.trim() !== '';
    const sections = isSearching ? searchAll(data, state.query) : listItems(data, state);
    const statuses = state.live?.statuses ?? {};
    count.textContent = countText(sections, state, isSearching);
    const selectedKey = state.selected ? `${state.selected.kind}:${state.selected.id}` : null;
    list.replaceChildren(
      ...sections.map((section) =>
        el('section', {}, [
          el('h2', { className: 'list__zone' }, [
            el('span', { text: section.zone }),
            el('span', { className: 'list__zone-count', text: sectionCount(section) }),
          ]),
          el(
            'ul',
            { className: 'list__rows' },
            section.items.map((item) => {
              const key = `${section.kind}:${item.id}`;
              return row(item, section.kind, selectedKey === key, onSelect, statuses[key]?.status);
            }),
          ),
        ]),
      ),
    );
  }

  function renderControls(state) {
    const isSearching = state.query.trim() !== '';
    for (const button of tabButtons) {
      button.setAttribute('aria-selected', String(!isSearching && button.dataset.tab === state.tab));
    }
    // The search looks everywhere, so the filters of one category do not apply to it.
    zoneRow.hidden = isSearching;
    for (const chip of diffChips) {
      chip.setAttribute('aria-pressed', String(!state.hiddenDiffs.includes(chip.dataset.diff)));
    }
    for (const chip of zoneChips) {
      chip.setAttribute('aria-pressed', String((state.zone ?? '') === chip.dataset.zone));
    }
    diffRow.hidden = isSearching || state.tab !== 'pistes';
    serviceRow.hidden = isSearching || state.tab !== 'services' || serviceChips.length === 0;
    for (const chip of serviceChips) {
      chip.setAttribute('aria-pressed', String(state.serviceKind === chip.dataset.kind));
    }
    openChip.hidden = isSearching || !state.live || (state.tab !== 'pistes' && state.tab !== 'lifts');
    openChip.setAttribute('aria-pressed', String(state.onlyOpen));
  }

  const LIST_KEYS = ['tab', 'query', 'zone', 'hiddenDiffs', 'selected', 'onlyOpen', 'live', 'serviceKind'];
  store.subscribe((state, previous) => {
    renderControls(state);
    if (LIST_KEYS.some((key) => state[key] !== previous[key])) renderList(state);
  });
  renderControls(store.get());
  renderList(store.get());

  return {
    /** Shows the user's position summary under the title, or hides it when null. */
    setLocationText(text) {
      locationLine.hidden = !text;
      locationLine.textContent = text ?? '';
      root.dataset.located = String(Boolean(text));
    },
    /** Scrolls the list so the selected row is in view. */
    revealSelected() {
      list.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
    },
  };
}
