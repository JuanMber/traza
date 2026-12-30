// "Acerca de" dialog: what the app is, who made it, where the data comes from, and the feedback form.
// Also starts the visit counter. Author, form and counter only appear once set in app-config.js.
import { ANALYTICS, AUTHOR, FEEDBACK } from '../app-config.js';
import {
  FEEDBACK_ENDPOINT,
  MESSAGE_MAX,
  analyticsPath,
  feedbackError,
  feedbackPayload,
  goatcounterUrl,
  outsideReferrer,
  visitUrl,
} from '../lib/feedback.js';
import { el } from './dom.js';
import { unlockFriends } from './friends.js';

const UNLOCK_TAPS = 5;
const SEND_TIMEOUT_MS = 15000;
const SOURCES = [
  'Relieve y ortofoto: IGN España (CC BY 4.0) e IGN France (Licence Ouverte).',
  'Pistas, remontes, sitios para comer y servicios: colaboradores de OpenStreetMap (ODbL).',
  'Tiempo: Open-Meteo. Estado de pistas: open-piste (CC BY 4.0), a partir de los partes de Lumiplan.',
];

/** "Creado por …" with a link, or null while the author is not configured. */
export function authorLine() {
  if (!AUTHOR.name) return null;
  const name = AUTHOR.url
    ? el('a', { href: AUTHOR.url, target: '_blank', rel: 'noopener noreferrer', text: AUTHOR.name })
    : el('span', { text: AUTHOR.name });
  return el('p', { className: 'about__author' }, [el('span', { text: 'Creado por ' }), name]);
}

async function send(payload) {
  const response = await fetch(FEEDBACK_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  // The service can answer 200 and still refuse the message.
  const result = await response.json();
  if (result?.success !== true) throw new Error('Web3Forms rejected the message');
}

function feedbackForm({ appName, resortName }) {
  if (!FEEDBACK.web3formsKey) return null;
  const message = el('textarea', {
    className: 'about__input',
    rows: 4,
    maxlength: MESSAGE_MAX,
    required: true,
    placeholder: '¿Qué mejorarías? ¿Algo que falle o que falte?',
    'aria-label': 'Tu mensaje',
  });
  const email = el('input', {
    className: 'about__input',
    type: 'email',
    autocomplete: 'email',
    placeholder: 'Tu correo, solo si quieres respuesta',
    'aria-label': 'Tu correo (opcional)',
  });
  // Honeypot: hidden from people, tempting for bots.
  const botcheck = el('input', { type: 'checkbox', name: 'botcheck', className: 'about__trap', tabindex: '-1', 'aria-hidden': 'true' });
  const status = el('p', { className: 'about__status', role: 'status' });
  const button = el('button', { className: 'about__send', type: 'submit', text: 'Enviar' });

  const form = el('form', { className: 'about__form', novalidate: true }, [
    el('h3', { className: 'about__heading', text: 'Tu opinión' }),
    message,
    email,
    botcheck,
    button,
    status,
    el('p', { className: 'about__small', text: 'El mensaje se envía por correo al autor mediante Web3Forms. No se guarda en la app.' }),
  ]);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = { message: message.value, email: email.value, botcheck: botcheck.checked ? 'on' : '' };
    const problem = feedbackError(values);
    status.dataset.error = String(Boolean(problem));
    if (problem) {
      status.textContent = problem;
      return;
    }
    button.disabled = true;
    status.textContent = 'Enviando…';
    try {
      await send(feedbackPayload(values, { key: FEEDBACK.web3formsKey, appName, resort: resortName }));
      form.reset();
      status.textContent = 'Enviado. ¡Gracias!';
    } catch {
      status.dataset.error = 'true';
      status.textContent = 'No se pudo enviar. Comprueba la conexión e inténtalo de nuevo.';
    } finally {
      button.disabled = false;
    }
  });
  return form;
}

/** Installed version and a button to look for a newer one. Only inside the Android app. */
function versionLine(updater, dialog) {
  if (!updater) return null;
  const status = el('p', { className: 'about__status', role: 'status' });
  const button = el('button', {
    className: 'about__update',
    type: 'button',
    text: 'Buscar actualizaciones',
    onClick: async () => {
      button.disabled = true;
      status.textContent = 'Buscando…';
      const message = await updater.check();
      status.textContent = message ?? '';
      button.disabled = false;
      if (!message) dialog.close(); // the notice of the new version is behind it
    },
  });
  const version = el('span', {});
  updater.installed().then((name) => {
    version.textContent = `Versión ${name}`;
  });
  return el('div', { className: 'about__version' }, [version, button, status]);
}

/** Friends is hidden from visitors: tapping the title five times brings it out on this device. */
function hiddenDoor(title) {
  let taps = 0;
  title.addEventListener('click', () => {
    taps += 1;
    if (taps < UNLOCK_TAPS) return;
    unlockFriends();
    window.location.reload();
  });
  return title;
}

/**
 * Builds the dialog once and wires every [data-about] control to open it.
 * @param {HTMLDialogElement} dialog
 * @param {{appName: string, resortName: string|null, updater?: object|null, appLink?: Node|null}} context
 */
export function createAbout(dialog, context) {
  const parts = [
    el('div', { className: 'about__head' }, [
      hiddenDoor(el('h2', { className: 'sheet__title', text: `Acerca de ${context.appName}` })),
      el('button', { className: 'icon-button', type: 'button', 'aria-label': 'Cerrar', text: '×', onClick: () => dialog.close() }),
    ]),
    el('p', {
      className: 'about__text',
      text: 'Mapas 3D no oficiales de estaciones de esquí, hechos con datos abiertos. Orientativos: confirma siempre en la estación y no los uses para decisiones de seguridad en montaña.',
    }),
    authorLine(),
    versionLine(context.updater, dialog),
    context.appLink,
    feedbackForm(context),
    goatcounterUrl(ANALYTICS.goatcounterCode) &&
      el('p', { className: 'about__small', text: 'La app cuenta las visitas con GoatCounter, sin cookies ni datos personales.' }),
    el('h3', { className: 'about__heading', text: 'Fuentes' }),
    el('ul', { className: 'about__sources' }, SOURCES.map((text) => el('li', { text }))),
  ];
  dialog.replaceChildren(...parts.filter(Boolean));
  // Close on the backdrop only: the press must start and end outside the box, so selecting
  // text and letting go outside does not close it.
  const isOutside = (event) => {
    const box = dialog.getBoundingClientRect();
    return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (event) => {
    pressedOutside = isOutside(event);
  });
  dialog.addEventListener('click', (event) => pressedOutside && isOutside(event) && dialog.close());
  for (const control of document.querySelectorAll('[data-about]')) {
    control.addEventListener('click', () => dialog.showModal());
  }
}

/**
 * Counts the visit (GoatCounter: no cookies, no personal data) when a site code is set.
 * It sends a single request with the page (start screen or resort), its title, the site the
 * visit came from and the screen size. Never the address itself: see analyticsPath.
 * @param {{id: string, name: string}|null} resort resort on screen, or null on the start screen
 */
export function startAnalytics(resort) {
  const endpoint = goatcounterUrl(ANALYTICS.goatcounterCode);
  if (!endpoint || import.meta.env.DEV) return;
  const url = visitUrl(endpoint, {
    path: analyticsPath(window.location.pathname, resort?.id ?? null),
    title: resort?.name ?? 'Inicio',
    referrer: outsideReferrer(document.referrer, window.location.origin),
    screen: `${window.screen.width},${window.screen.height},${window.devicePixelRatio || 1}`,
  });
  // no-referrer: the browser must not attach the page address (with its query) to the request.
  fetch(url, { mode: 'no-cors', credentials: 'omit', keepalive: true, referrerPolicy: 'no-referrer' }).catch(() => null);
}
