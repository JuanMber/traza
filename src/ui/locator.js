// Thin wrapper over the browser Geolocation API (or the native GPS inside the Android app).
// It only reads the position; sharing it with a group is up to ui/friends.js.
import { isFatalLocationError } from '../lib/location.js';
import { isNativeApp } from '../platform.js';
import { createNativeLocator } from './locator-native.js';

const WATCH_OPTIONS = { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 };

/**
 * @param {object} handlers
 * @param {(fix: {lon: number, lat: number, accuracy: number}) => void} handlers.onFix
 * @param {(code: number) => void} handlers.onError the GPS cannot be used: GeolocationPositionError
 *   code, or 0 if unsupported. The watch has stopped.
 * @param {() => void} [handlers.onWaiting] no signal yet (indoors, in a gondola). The watch goes on.
 */
export function createLocator({ onFix, onError, onWaiting = () => {} }) {
  if (isNativeApp()) return createNativeLocator({ onFix, onError });
  let watchId = null;
  let hasFix = false;
  let toldWaiting = false; // once per start, not at every timeout

  function stop() {
    if (watchId === null) return;
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }

  function watch() {
    if (!('geolocation' in navigator)) {
      onError(0);
      return;
    }
    stop();
    watchId = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) => {
        hasFix = true;
        onFix({ lon: coords.longitude, lat: coords.latitude, accuracy: coords.accuracy, speed: coords.speed, t: timestamp });
      },
      (error) => {
        // A lost signal is part of a day in the mountains: only a refusal ends the watch.
        if (isFatalLocationError(error.code)) {
          stop();
          onError(error.code);
        } else if (!hasFix && !toldWaiting) {
          toldWaiting = true;
          onWaiting();
        }
      },
      WATCH_OPTIONS,
    );
  }

  return {
    start() {
      hasFix = false;
      toldWaiting = false;
      watch();
    },
    stop,
    /** Starts the watch again if it was running: browsers freeze it while the page is hidden. */
    refresh: () => watchId !== null && watch(),
  };
}
