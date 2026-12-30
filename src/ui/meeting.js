// The meeting point on the map: one star at most, chosen by the user or by the group in use.
// The personal one never leaves the device; the group's is saved by ui/friends.js.
import { cleanName } from '../lib/friends.js';
import { meetingInUse, placeMeeting, readMeeting } from '../lib/meeting.js';
import { el } from './dom.js';
import { storage } from './storage.js';

const DEFAULT_NAME = 'Punto de quedada';
const NAME_MAX = 40; // same limit as database.rules.json

function starPin(point, onClick) {
  const note = point.shared ? 'Quedada del grupo' : 'Tu punto de quedada';
  return el('button', { className: 'meeting-pin', type: 'button', title: `${point.name}: ${note}`, onClick }, [
    el('span', { className: 'meeting-pin__badge', 'aria-hidden': 'true', text: '★' }),
    el('span', { className: 'meeting-pin__text' }, [
      el('span', { className: 'meeting-pin__name', text: point.name }),
      el('span', { className: 'meeting-pin__note', text: note }),
    ]),
  ]);
}

/** Star under the finger during a long press. */
const draftPin = () =>
  el('span', { className: 'meeting-pin meeting-pin--draft' }, [
    el('span', { className: 'meeting-pin__badge', 'aria-hidden': 'true', text: '★' }),
  ]);

const button = (text, variant, onClick, type = 'button') =>
  el('button', { className: `friends__button friends__button--${variant}`, type, text, onClick });

const groupLabel = (group) => (group.name ? `«${group.name}»` : 'tu grupo');

/** "Who is it for": only asked to someone with a group in use. */
function audienceChoice(group, isShared) {
  const option = (value, text, checked) =>
    el('label', { className: 'meeting__option' }, [
      el('input', { type: 'radio', name: 'audience', value, checked }),
      el('span', { text }),
    ]);
  return el('fieldset', { className: 'meeting__audience' }, [
    el('legend', { className: 'friends__label', text: 'Quién lo ve' }),
    option('group', `Todos en ${groupLabel(group)}`, isShared),
    option('own', 'Solo yo', !isShared),
  ]);
}

/**
 * @param {object} options
 * @param {HTMLDialogElement} options.dialog
 * @param {object} options.data map data (frame, heightmap, resort)
 * @param {object} options.view needs addPin and flyToPoint
 * @param {(message: string) => void} options.onMessage short notices for the user
 */
export function createMeeting({ dialog, data, view, onMessage }) {
  const key = `traza-quedada-${data.resort.id}`;
  const listeners = new Set();
  let own = readMeeting(storage.read(key));
  let group = null; // {name, spot, save} while a group is in use
  let point = null; // the one on the map
  let editingShared = false; // the open form shows the group's point
  let removePin = () => {};
  let removeDraft = () => {};

  function refresh() {
    const next = meetingInUse({ own: placeMeeting(own, data), group: placeMeeting(group?.spot, data) });
    if (JSON.stringify(next) === JSON.stringify(point)) return;
    point = next;
    removePin();
    removePin = point ? view.addPin(point.x, point.z, starPin(point, edit)) : () => {};
    for (const listener of listeners) listener(point);
  }

  function close() {
    removeDraft();
    dialog.close();
  }

  function saveOwn(spot) {
    own = spot;
    storage.write(key, spot);
    refresh();
  }

  /** Not waited for: without signal it shows at once and is sent later, if the app is still open. */
  function saveForGroup(spot) {
    if (!navigator.onLine) onMessage('Sin conexión: tu grupo lo verá cuando haya señal. No cierres la app hasta entonces.');
    group.save(spot).catch((error) => onMessage(error.message));
  }

  function save(spot, isForGroup) {
    if (isForGroup) return void saveForGroup(spot);
    saveOwn(spot);
    if (point?.shared) onMessage('Guardado solo para ti. Mientras uses este grupo se ve el punto del grupo.');
  }

  function remove(isShared) {
    if (!isShared) saveOwn(null);
    else if (group) saveForGroup(null);
  }

  /** @param {{name: string, lon: number, lat: number}} spot @param {{isNew: boolean}} options */
  function openForm(spot, { isNew }) {
    const input = el('input', {
      className: 'about__input',
      name: 'name',
      value: spot.name,
      maxlength: String(NAME_MAX),
      placeholder: DEFAULT_NAME,
      autocomplete: 'off',
    });
    const isShared = isNew ? Boolean(group) : point.shared;
    editingShared = !isNew && isShared;
    const audience = group && audienceChoice(group, isShared);
    const form = el('form', { className: 'about__form' }, [
      el('label', { className: 'friends__field' }, [el('span', { className: 'friends__label', text: 'Nombre' }), input]),
      audience,
      isNew && point && el('p', { className: 'about__small', text: `Ahora se ve «${point.name}».` }),
      el('div', { className: 'friends__editor-actions' }, [
        button('Cancelar', 'ghost', close),
        button('Guardar', 'primary', null, 'submit'),
      ]),
      !isNew &&
        el('div', { className: 'meeting__more' }, [
          button('Ver en el mapa', 'link', () => {
            close();
            view.flyToPoint(spot.x, spot.z);
          }),
          button(isShared ? 'Quitar para todo el grupo' : 'Quitar', 'link', () => {
            close();
            remove(isShared);
          }),
        ]),
    ]);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const isForGroup = Boolean(group) && new FormData(form).get('audience') === 'group';
      close();
      save({ name: cleanName(input.value) ?? DEFAULT_NAME, lon: spot.lon, lat: spot.lat }, isForGroup);
    });
    dialog.replaceChildren(
      el('h2', { className: 'sheet__title', text: isNew ? 'Quedar aquí' : 'Punto de quedada' }),
      form,
    );
    dialog.showModal();
  }

  const edit = () => openForm(point, { isNew: false });

  // A group that changes or goes away under an open form would save to the wrong place.
  function setGroup(next) {
    const isOtherGroup = Boolean(next) !== Boolean(group);
    // Another member got there first: the old form would undo their change.
    const isOutdated = editingShared && JSON.stringify(next?.spot) !== JSON.stringify(group?.spot);
    if (dialog.open && (isOtherGroup || isOutdated)) {
      close();
      if (!isOtherGroup) onMessage('Alguien del grupo acaba de cambiar el punto de quedada.');
    }
    group = next;
    refresh();
  }

  dialog.addEventListener('close', () => removeDraft()); // Escape or the back button of the phone
  refresh();

  return {
    /** @returns {{name: string, lon: number, lat: number, x: number, z: number, shared: boolean}|null} */
    current: () => point,
    /** @param {(point: object|null) => void} listener */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setGroup,
    /** Asks for the name and the audience of a new point. */
    propose({ x, z }, name = '') {
      const [lon, lat] = data.frame.toLonLat(x, z);
      openForm({ name: name.slice(0, NAME_MAX), lon, lat }, { isNew: true });
    },
    /** Star that follows a long press; null takes it away. */
    showDraft(spot) {
      removeDraft();
      removeDraft = spot ? view.addPin(spot.x, spot.z, draftPin()) : () => {};
    },
  };
}
