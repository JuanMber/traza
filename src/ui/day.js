// "Mi día": kilometres skied, metres dropped and top speed, counted from the GPS while
// "Mi ubicación" is on. A pill on the map shows the running total; tapping it opens the details.
import { addFix, breakTrack, dateKey, daySummary, emptyDay, restoreDay, toGpx } from '../lib/track.js';
import { isNativeApp } from '../platform.js';
import { el } from './dom.js';
import { shareTextFile } from './share-file.js';

const SAVE_EVERY_MS = 15000;
const HIDDEN_SAVE_EVERY_MS = 5000;
const SHOW_FROM_M = 100; // the pill appears once there is something to tell
const HISTORY_DAYS = 60;

const format = (value, digits = 0) =>
  value.toLocaleString('es-ES', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const storage = {
  read(key) {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch {
      return null; // private mode or a damaged copy: start again
    }
  },
  write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Private mode or no room left: the day lasts while the app stays open.
    }
  },
};

const summaryOf = ({ date, skiMetres, dropMetres, maxKmh }) => ({ date, skiMetres, dropMetres, maxKmh });

/**
 * @param {object} options
 * @param {HTMLElement} options.root the details card
 * @param {HTMLElement} options.chip the pill on the map
 * @param {{id: string, name: string}} options.resort
 * @param {() => void} options.onOpen the card is about to show: make room for it
 * @param {(message: string) => void} options.onMessage short notices for the user
 */
export function createDay({ root, chip, resort, onOpen, onMessage }) {
  const dayKey = `traza-dia-${resort.id}`;
  const historyKey = `traza-dias-${resort.id}`;
  const savedHistory = storage.read(historyKey);
  let day = restoreDay(storage.read(dayKey)) ?? emptyDay(dateKey(Date.now()));
  let history = Array.isArray(savedHistory) ? savedHistory : [];
  let isOpen = false;
  let isClearing = false; // "Borrar el día" asks twice
  let isDirty = false;
  let drawn = '';
  let savedAt = 0;
  let figures = null; // the open card's nodes that change while skiing

  function save() {
    if (!isDirty) return;
    isDirty = false;
    savedAt = Date.now();
    // The thread is not kept: after a restart the next fix begins a new stretch.
    storage.write(dayKey, breakTrack(day));
  }

  /** Yesterday goes to the history as a summary; its track is not kept. */
  function startDay(date) {
    if (day.skiMetres >= SHOW_FROM_M) {
      history = [...history.filter((entry) => entry.date !== day.date), summaryOf(day)].slice(-HISTORY_DAYS);
      storage.write(historyKey, history);
    }
    day = emptyDay(date);
    isDirty = true;
    save();
  }

  function seasonText() {
    const days = [...history, ...(day.skiMetres >= SHOW_FROM_M ? [summaryOf(day)] : [])];
    if (days.length < 2) return null;
    const km = days.reduce((total, entry) => total + entry.skiMetres, 0) / 1000;
    const top = Math.max(...days.map((entry) => entry.maxKmh));
    return `Temporada: ${format(km, 1)} km en ${days.length} días · máxima ${format(top)} km/h`;
  }

  async function shareGpx() {
    try {
      await shareTextFile({
        name: `traza-${resort.id}-${day.date}.gpx`,
        text: toGpx(day, resort.name),
        type: 'application/gpx+xml',
        title: `${resort.name} · ${day.date}`,
      });
    } catch {
      onMessage('No se pudo preparar el archivo. Inténtalo de nuevo.');
    }
  }

  function clear() {
    if (!isClearing) {
      isClearing = true;
      render();
      return;
    }
    isClearing = false;
    day = emptyDay(day.date);
    isDirty = true;
    save();
    close();
  }

  const figureTexts = (summary) => ({
    title: `${format(summary.km, 1)} km esquiados`,
    speed: `${format(summary.maxKmh)} km/h`,
    drop: `${format(summary.drop)} m`,
    lift: `${format(summary.liftKm, 1)} km`,
    season: seasonText() ?? '',
  });

  /** Builds the card and remembers the nodes whose text changes while skiing. */
  function buildCard() {
    const value = () => el('dd', { className: 'stat__value' });
    figures = { title: el('h2', { className: 'card__title' }), speed: value(), drop: value(), lift: value(), season: el('p', { className: 'day__season' }) };
    const stat = (label, node) => el('div', { className: 'stat' }, [el('dt', { className: 'stat__label', text: label }), node]);
    root.replaceChildren(
      el('div', { className: 'card__head' }, [
        el('div', {}, [el('p', { className: 'eyebrow', text: `Mi día · ${resort.name}` }), figures.title]),
        el('button', { className: 'icon-button', type: 'button', 'aria-label': 'Cerrar', text: '×', onClick: close }),
      ]),
      el('dl', { className: 'card__stats' }, [
        stat('Velocidad máxima', figures.speed),
        stat('Desnivel bajado', figures.drop),
        stat('En remontes', figures.lift),
      ]),
      figures.season,
      el('p', {
        className: 'day__note',
        text: 'Se cuenta solo con el GPS mientras «Mi ubicación» está activa, y se guarda únicamente en este dispositivo.',
      }),
      el('div', { className: 'card__actions' }, [
        el('button', {
          className: 'card__focus card__focus--route',
          type: 'button',
          text: isNativeApp() ? 'Compartir GPX' : 'Guardar GPX',
          disabled: day.track.length < 2,
          onClick: shareGpx,
        }),
        el('button', { className: 'card__focus', type: 'button', text: isClearing ? '¿Seguro? Borrar' : 'Borrar el día', onClick: clear }),
      ]),
    );
  }

  function render() {
    const summary = daySummary(day);
    chip.hidden = day.skiMetres < SHOW_FROM_M;
    chip.textContent = `${format(summary.km, 1)} km · ${format(summary.maxKmh)} km/h`;
    chip.setAttribute('aria-label', `Mi día: ${chip.textContent}`);
    chip.setAttribute('aria-expanded', String(isOpen));
    root.hidden = !isOpen;
    if (!isOpen) return;
    // The buttons are rebuilt only when they change: a tap must not land on a node just replaced.
    const signature = JSON.stringify([isClearing, day.track.length < 2]);
    if (signature !== drawn || !figures) {
      drawn = signature;
      buildCard();
    }
    const texts = figureTexts(summary);
    for (const [key, node] of Object.entries(figures)) {
      if (node.textContent !== texts[key]) node.textContent = texts[key];
    }
    figures.season.hidden = !texts.season;
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    isClearing = false;
    figures = null;
    render();
  }

  function open() {
    onOpen();
    isOpen = true;
    render();
  }

  chip.addEventListener('click', () => (isOpen ? close() : open()));
  setInterval(save, SAVE_EVERY_MS);
  // The page may be closed without warning: keep what has been counted so far.
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') save();
  });
  if (day.date !== dateKey(Date.now())) startDay(dateKey(Date.now()));
  render();

  return {
    /** @param {object} fix a located fix: x, z, lon, lat, ele, accuracy, plus speed (m/s) and t (ms) */
    add(fix) {
      const today = dateKey(fix.t);
      if (today !== day.date) startDay(today);
      const next = addFix(day, fix);
      if (next === day) return;
      day = next;
      isDirty = true;
      // Hidden pages get their timers slowed or stopped, and may be closed without a word.
      if (document.visibilityState === 'hidden' && Date.now() - savedAt >= HIDDEN_SAVE_EVERY_MS) save();
      render();
    },
    /** The GPS was off for a while: what comes next is not joined to what came before. */
    rest() {
      day = breakTrack(day);
    },
    close,
  };
}
