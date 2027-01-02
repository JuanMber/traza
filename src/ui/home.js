// Start screen: the list of resorts. Each card is a plain link, so it works without the map.
import { ANDROID_APP } from '../app-config.js';
import { offersAndroidApp } from '../lib/update.js';
import { isNativeApp } from '../platform.js';
import { resortHref } from '../resorts/index.js';
import { studioSeal } from './about.js';
import { el } from './dom.js';

/** Direct download of the latest APK, where it can be used. Null elsewhere. */
export const androidLink = (className) =>
  offersAndroidApp({ isNative: isNativeApp(), userAgent: navigator.userAgent }) &&
  el('a', { className, href: ANDROID_APP.downloadUrl, text: 'Descargar para Android' });

function resortCard(resort) {
  return el('li', {}, [
    el('a', { className: 'home__card', href: resortHref(resort.id) }, [
      el('span', { className: 'home__region', text: resort.region }),
      el('span', { className: 'home__name', text: resort.name }),
      el('span', { className: 'home__blurb', text: resort.blurb }),
      el('span', { className: 'home__go', text: 'Abrir el mapa →' }),
    ]),
  ]);
}

/**
 * @param {HTMLElement} root
 * @param {{appName: string, resorts: object[], notice?: string|null}} content
 */
export function renderHome(root, { appName, resorts, notice = null }) {
  const parts = [
    el('header', { className: 'home__head' }, [
      el('img', { className: 'home__logo', src: `${import.meta.env.BASE_URL}logo.svg`, alt: '', width: 84, height: 84 }),
      el('p', { className: 'eyebrow', text: 'Mapas de esquí en 3D' }),
      el('h1', { className: 'home__title', text: appName }),
      el('p', {
        className: 'home__lead',
        text: 'Pistas, remontes, sitios para comer, webcams, tiempo y sombras a cualquier hora sobre el relieve real. Elige estación.',
      }),
    ]),
    androidLink('home__app'),
    notice && el('p', { className: 'home__notice', role: 'alert', text: notice }),
    el('ul', { className: 'home__list' }, resorts.map(resortCard)),
    el('footer', { className: 'home__foot' }, [
      el('p', { text: 'Mapas no oficiales hechos con datos abiertos: IGN España, IGN France, OpenStreetMap, Open-Meteo y open-piste.' }),
      el('button', { className: 'home__about', type: 'button', dataset: { about: '' }, text: 'Acerca de' }),
      studioSeal(),
    ]),
  ];
  root.replaceChildren(...parts.filter(Boolean));
}
