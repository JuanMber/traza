// Realtime Database over plain requests. The free plan allows 100 open connections at a time and
// these do not count as one, so any number of phones can use groups at once.

const TIMEOUT_MS = 15000;

export const isDenied = (error) => error?.code === 'PERMISSION_DENIED';
export const isOffline = (error) => error?.code === 'NETWORK_ERROR';

const failure = (code, cause) => Object.assign(new Error(code, { cause }), { code });

/**
 * @param {object} options
 * @param {string} options.databaseURL may carry the namespace of the emulator (?ns=)
 * @param {() => Promise<string>} options.getToken token of the signed-in account
 * @param {typeof fetch} [options.request]
 */
export function createRest({ databaseURL, getToken, request = (...args) => fetch(...args) }) {
  async function urlOf(path, params) {
    const url = new URL(databaseURL);
    url.pathname = `/${path}.json`;
    url.searchParams.set('auth', await getToken());
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
    return url.href;
  }

  async function call(method, path, value, params = {}) {
    let response;
    try {
      response = await request(await urlOf(path, params), {
        method,
        body: value === undefined ? undefined : JSON.stringify(value),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });
      if (response.ok) return await response.json();
    } catch (error) {
      // An account that is no longer valid is not a matter of signal: say so.
      const isAccount = error?.code?.startsWith('auth/') && error.code !== 'auth/network-request-failed';
      throw isAccount ? error : failure('NETWORK_ERROR', error);
    }
    // The database answers 401 both to a rule that says no and to a value that is not valid.
    throw failure(response.status >= 500 || response.status === 429 ? 'NETWORK_ERROR' : 'PERMISSION_DENIED');
  }

  return {
    urlOf: (path) => urlOf(path, {}),
    get: (path) => call('GET', path),
    /** Whether there is something at a path, without downloading it. */
    exists: async (path) => (await call('GET', path, undefined, { shallow: 'true' })) !== null,
    set: (path, value) => call('PUT', path, value),
    remove: (path) => call('DELETE', path),
    /** Writes several paths, all or none. @param {Record<string, unknown>} values null removes */
    update: (values) => call('PATCH', '', values),
  };
}
