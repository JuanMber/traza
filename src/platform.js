// Where the app is running: the web, or the Android app that wraps it (Capacitor).
// The code and the data are the same in both; only what the browser cannot do differs.
import { Capacitor } from '@capacitor/core';

/** True inside the installed Android app, false in any browser. */
export const isNativeApp = () => Capacitor.isNativePlatform();
