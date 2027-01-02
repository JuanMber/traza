// Values only the owner of the app can provide. While one is null, the feature it feeds stays hidden.

/** Studio behind the app: where its seal leads, in the About dialog and on the start screen. */
export const STUDIO_URL = 'https://astravonstudio.com/';

/**
 * Feedback form. The access key comes from https://web3forms.com (created with the address
 * that should receive the messages). It is public by design: it can only send mail to that address.
 */
export const FEEDBACK = { web3formsKey: 'd25d8143-cdec-4ee6-8a63-9a7ccac74a3c' };

/** Where the web is published. The Android app reads the hourly piste bulletins from here. */
export const PUBLISHED_SITE = 'https://juanmber.github.io/traza/';

/** What "Amigos" stores, for how long, and how to delete it. */
export const PRIVACY_URL = `${PUBLISHED_SITE}privacidad.html`;

/** Visit counter. The code is the GoatCounter site name: 'traza' for traza.goatcounter.com. */
export const ANALYTICS = { goatcounterCode: 'traza' };

/** Android app: the APK of the latest release, and what GitHub says about it (asked by the app itself). */
export const ANDROID_APP = {
  downloadUrl: 'https://github.com/JuanMber/traza/releases/latest/download/traza.apk',
  latestReleaseUrl: 'https://api.github.com/repos/JuanMber/traza/releases/latest',
};
