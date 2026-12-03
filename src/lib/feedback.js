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

/** Address of the GoatCounter endpoint for a site code, or null when the code is not a plain name. */
export const goatcounterUrl = (code) =>
  typeof code === 'string' && /^[a-z0-9-]{1,60}$/.test(code) ? `https://${code}.goatcounter.com/count` : null;
