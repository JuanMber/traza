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
