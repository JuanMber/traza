// Updates of the installed Android app: asks GitHub for the latest release and, when it is newer,
// offers to install it. Nothing is downloaded until the user accepts (UpdaterPlugin.java does it).
import { registerPlugin } from '@capacitor/core';
import { ANDROID_APP } from '../app-config.js';
import { isNewer, readRelease } from '../lib/update.js';
import { el } from './dom.js';

const Updater = registerPlugin('Updater');

const CHECK_EVERY_MS = 30 * 60 * 1000;
const TIMEOUT_MS = 15000;
const LAST_KEY = 'actualizacion'; // {at, release}: every map is a page load, do not ask GitHub each time
const LATER_KEY = 'actualizacion-luego'; // version put off until the app is opened again

const ERRORS = {
  PERMISSION: 'Permite a Traza instalar aplicaciones en los ajustes que se acaban de abrir, vuelve aquí y pulsa «Instalar» otra vez.',
  CANCELLED: 'Instalación cancelada. Puedes hacerlo cuando quieras.',
  SIGNATURE: 'Esta versión no se puede instalar encima de la tuya. Descárgala desde la web.',
  STORAGE: 'No hay espacio suficiente en el móvil para actualizar.',
};
const errorText = (error) => ERRORS[error?.code] ?? 'No se pudo actualizar. Comprueba la conexión e inténtalo de nuevo.';

function read(storage, key) {
  try {
    return JSON.parse(storage.getItem(key));
  } catch {
    return null;
  }
}

function save(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Without storage it only asks more often.
  }
}

async function latestRelease({ force }) {
  const last = read(localStorage, LAST_KEY);
  const age = Date.now() - (last?.at ?? 0);
  if (!force && age >= 0 && age < CHECK_EVERY_MS) return last.release;
  const response = await fetch(ANDROID_APP.latestReleaseUrl, {
    headers: { Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    referrerPolicy: 'no-referrer',
    cache: 'no-cache',
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const release = readRelease(await response.json());
  save(localStorage, LAST_KEY, { at: Date.now(), release });
  return release;
}

/**
 * @param {HTMLElement} root where the notice is drawn
 * @returns {{check: () => Promise<string|null>, installed: () => Promise<string>}}
 *   `check` looks for a new version now: null when the notice is up, otherwise what to tell the user
 */
export function createUpdater(root) {
  let installing = false;
  const installed = () => Updater.info().then(({ version }) => version);

  function render(release, { message = null, isError = false, percent = null } = {}) {
    const busy = percent !== null;
    root.replaceChildren(
      el('p', { className: 'update__title', text: 'Nueva versión de Traza' }),
      el('p', { className: 'update__text', dataset: { error: String(isError) }, role: 'status', text: message ?? `La ${release.version} ya está disponible.` }),
      busy
        ? el('progress', { className: 'update__progress', max: 100, value: percent, 'aria-label': 'Descarga de la actualización' })
        : el('div', { className: 'update__actions' }, [
            el('button', { className: 'update__button update__button--main', type: 'button', text: 'Instalar', onClick: () => install(release) }),
            el('button', { className: 'update__button', type: 'button', text: 'Más tarde', onClick: () => putOff(release) }),
          ]),
    );
    root.hidden = false;
  }

  function putOff(release) {
    save(sessionStorage, LATER_KEY, release.version);
    root.hidden = true;
  }

  async function install(release) {
    if (installing) return;
    installing = true;
    render(release, { message: 'Descargando…', percent: 0 });
    let progress = null;
    try {
      progress = await Updater.addListener('progress', ({ percent }) =>
        percent < 100
          ? render(release, { message: `Descargando… ${percent} %`, percent })
          : render(release, { message: 'Instalando. La app se cerrará: vuelve a abrirla al terminar.', percent }),
      );
      await Updater.install({ tag: release.tag, size: release.size, sha256: release.sha256 });
    } catch (error) {
      render(release, { message: errorText(error), isError: true });
    } finally {
      installing = false;
      progress?.remove();
    }
  }

  /** The newer release, or null when the app is up to date. */
  async function find({ force }) {
    const [release, version] = await Promise.all([latestRelease({ force }), installed()]);
    return release && isNewer(release.version, version) ? release : null;
  }

  async function checkQuietly() {
    if (installing) return;
    // Offline or GitHub down: it will be asked again later, nothing to tell the user.
    const release = await find({ force: false }).catch(() => null);
    if (release && !installing && root.hidden && read(sessionStorage, LATER_KEY) !== release.version) render(release);
  }

  checkQuietly();
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && checkQuietly());

  return {
    installed,
    async check() {
      if (installing) return 'Ya se está actualizando.';
      try {
        const release = await find({ force: true });
        if (!release) return 'Tienes la última versión.';
        render(release);
        return null;
      } catch {
        return 'No se pudo comprobar. Inténtalo de nuevo más tarde.';
      }
    },
  };
}
