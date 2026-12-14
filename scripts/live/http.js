// One polite download for the bulletin readers.

const TIMEOUT_MS = 20000;
// Some resort sites refuse clients that do not look like a browser.
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; ski-3d-map/0.1)', Accept: 'application/json, text/html;q=0.9' };

/** @param {string} url @returns {Promise<string>} the body; throws on a failed answer */
export async function fetchText(url) {
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`HTTP ${response.status} en ${new URL(url).host}`);
  return decode(new Uint8Array(await response.arrayBuffer()));
}

/** Some resort pages announce UTF-8 and send Latin-1: fall back when the bytes are not valid UTF-8. */
export function decode(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Totals for the summary pill, counted from the entries themselves. */
export function countOpen(entries) {
  return { open: entries.filter((entry) => entry.status === 'open').length, total: entries.length };
}

const NAMED_ENTITIES = { amp: '&', quot: '"', apos: "'", nbsp: ' ', ntilde: 'ñ', Ntilde: 'Ñ', uuml: 'ü', Uuml: 'Ü' };
const ACCENTED = { acute: '\u0301', grave: '\u0300' };

/** One HTML entity as text: "&#241;", "&#xF1;", "&ntilde;", "&Aacute;". Unknown ones stay as written. */
function entityText(entity, body) {
  const code = /^#x([0-9a-f]+)$/i.exec(body)?.[1];
  const number = code ? Number.parseInt(code, 16) : Number(/^#(\d+)$/.exec(body)?.[1]);
  if (Number.isInteger(number) && number > 0 && number <= 0x10ffff) return String.fromCodePoint(number);
  if (Object.hasOwn(NAMED_ENTITIES, body)) return NAMED_ENTITIES[body];
  const accented = /^([a-z])(acute|grave)$/i.exec(body);
  return accented ? (accented[1] + ACCENTED[accented[2].toLowerCase()]).normalize('NFC') : entity;
}

/** Text of a piece of markup with its HTML entities resolved. */
export const decodeEntities = (text) => text.replace(/&(#?\w+);/g, entityText).trim();
