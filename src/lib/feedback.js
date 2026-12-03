// Pure helpers for the feedback form: validation and the request sent to Web3Forms.

export const FEEDBACK_ENDPOINT = 'https://api.web3forms.com/submit';
export const MESSAGE_MIN = 10;
export const MESSAGE_MAX = 2000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * @param {{message: string, email: string}} form
 * @returns {string|null} what is wrong, in words for the user, or null when it can be sent
 */
export function feedbackError({ message, email }) {
  const text = message.trim();
  if (text.length < MESSAGE_MIN) return `Cuéntanos un poco más (mínimo ${MESSAGE_MIN} caracteres).`;
  if (text.length > MESSAGE_MAX) return `El mensaje es demasiado largo (máximo ${MESSAGE_MAX} caracteres).`;
  if (email.trim() && !EMAIL.test(email.trim())) return 'El correo no parece válido. Puedes dejarlo vacío.';
  return null;
}

/**
 * Body of the request. `botcheck` is the honeypot Web3Forms expects: a field people never fill.
 * @param {{message: string, email: string, botcheck?: string}} form
 * @param {{key: string, appName: string, resort: string|null}} context
 */
export function feedbackPayload({ message, email, botcheck = '' }, { key, appName, resort }) {
  const where = resort ? ` (${resort})` : '';
  return {
    access_key: key,
    subject: `Opinión sobre ${appName}${where}`,
    from_name: appName,
    message: message.trim(),
    ...(email.trim() ? { email: email.trim() } : {}),
    botcheck,
  };
}

/**
 * What the visit counter records as the page: the start screen, or one resort.
 * Nothing else from the address is ever sent: a link may carry a group invite code
 * (?grupo=…), which is a key to that group, or the piste someone is looking at.
 * @param {string} pathname location.pathname
 * @param {string|null} resortId id of the resort on screen, or null on the start screen
 */
export const analyticsPath = (pathname, resortId) => (resortId ? `${pathname}?estacion=${resortId}` : pathname);

/**
 * Where the visit came from, only when it is another site. A referrer on this same site is
 * dropped: the old per-resort pages redirect here and their address may carry an invite code.
 */
export function outsideReferrer(referrer, origin) {
  try {
    return new URL(referrer).origin === origin ? '' : referrer;
  } catch {
    return ''; // no referrer, or not a URL
  }
}

/**
 * The one request that records a visit. The app builds it itself instead of loading the
 * counter's script, which would also send the whole query string of the page.
 * @param {string} endpoint see goatcounterUrl
 * @param {{path: string, title: string, referrer: string, screen: string}} visit
 */
export function visitUrl(endpoint, { path, title, referrer, screen }) {
  const params = new URLSearchParams({ p: path, t: title, r: referrer, s: screen, rnd: Math.random().toString(36).slice(2, 7) });
  return `${endpoint}?${params}`;
}

/** Address of the GoatCounter endpoint for a site code, or null when the code is not a plain name. */
export const goatcounterUrl = (code) =>
  typeof code === 'string' && /^[a-z0-9-]{1,60}$/.test(code) ? `https://${code}.goatcounter.com/count` : null;
