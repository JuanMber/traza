// GPS for the installed Android app: unlike a web page, it goes on with the screen locked or
// the app in the background. Android shows a fixed notification while it does.
import { registerPlugin } from '@capacitor/core';

const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');

const PERMISSION_DENIED = 1; // same code as the browser's GeolocationPositionError
const UNAVAILABLE = 2;
const WATCH_OPTIONS = {
  backgroundTitle: 'Traza está usando tu ubicación',
  backgroundMessage: 'Sigue activa con la pantalla apagada. Apágala en la app cuando termines.',
  requestPermissions: true,
  stale: false,
  distanceFilter: 10, // metres: enough for a map, and kinder to the battery than every fix
};

/** Same contract as createLocator in locator.js. */
export function createNativeLocator({ onFix, onError }) {
  let watcher = null; // promise of the watcher id while a watch is running
  let run = 0; // tells a stale callback from the current watch

  function stop() {
    run += 1;
    const pending = watcher;
    watcher = null;
    // Nothing to report if this fails: the watch is being dropped either way.
    pending?.then((id) => BackgroundGeolocation.removeWatcher({ id })).catch(() => {});
  }

  function start() {
    stop();
    const current = run;
    const fail = (code) => {
      if (current !== run) return;
      stop();
      onError(code);
    };
    watcher = BackgroundGeolocation.addWatcher(WATCH_OPTIONS, (location, error) => {
      if (current !== run) return;
      // A refusal ends the watch; anything else is a passing lack of signal.
      if (error) {
        if (error.code === 'NOT_AUTHORIZED') fail(PERMISSION_DENIED);
        return;
      }
      if (!location) return;
      const { longitude: lon, latitude: lat, accuracy, speed, time } = location;
      onFix({ lon, lat, accuracy, speed, t: time ?? Date.now() });
    });
    watcher.catch(() => fail(UNAVAILABLE));
  }

  return {
    start,
    stop,
    /** The native watch is not frozen while the app is hidden: nothing to restart. */
    refresh: () => {},
  };
}
