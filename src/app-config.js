// Values only the owner of the app can provide. While one is null, the feature it feeds stays hidden.

/** Shown as "Creado por …" with a link, in the About dialog and on the start screen. */
export const AUTHOR = {
  name: null, // e.g. 'Nombre Apellido'
  url: null, // e.g. 'https://www.linkedin.com/in/usuario/'
};

/**
 * Feedback form. The access key comes from https://web3forms.com (created with the address
 * that should receive the messages). It is public by design: it can only send mail to that address.
 */
export const FEEDBACK = { web3formsKey: null };

/** Visit counter. The code is the GoatCounter site name: 'pistas3d' for pistas3d.goatcounter.com. */
export const ANALYTICS = { goatcounterCode: null };
