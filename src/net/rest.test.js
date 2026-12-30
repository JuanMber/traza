import { describe, expect, test, vi } from 'vitest';
import { createRest, isDenied, isOffline } from './rest.js';

const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
const setup = (respond, databaseURL = 'https://db.example') => {
  const request = vi.fn(respond);
  return { request, rest: createRest({ databaseURL, getToken: async () => 'tok/1', request }) };
};

describe('createRest', () => {
  test('reads a value with the session token', async () => {
    const { request, rest } = setup(async () => reply(200, { a: 1 }));
    expect(await rest.get('groups/ABC/name')).toEqual({ a: 1 });
    expect(request.mock.calls[0][0]).toBe('https://db.example/groups/ABC/name.json?auth=tok%2F1');
  });

  test('keeps the namespace of the local emulator', async () => {
    const { request, rest } = setup(async () => reply(200, true), 'http://localhost:9000/?ns=demo');
    expect(await rest.exists('groups/ABC/created')).toBe(true);
    expect(request.mock.calls[0][0]).toBe('http://localhost:9000/groups/ABC/created.json?ns=demo&auth=tok%2F1&shallow=true');
  });

  test('writes, removes and updates several paths at once', async () => {
    const { request, rest } = setup(async () => reply(200, null));
    await rest.set('a', { x: 1 });
    await rest.remove('a');
    await rest.update({ 'a/b': null, c: 2 });
    expect(request.mock.calls.map(([, options]) => [options.method, options.body])).toEqual([
      ['PUT', '{"x":1}'],
      ['DELETE', undefined],
      ['PATCH', '{"a/b":null,"c":2}'],
    ]);
  });

  test('tells a refusal from a lost connection', async () => {
    const denied = await setup(async () => reply(401, { error: 'Permission denied' })).rest.get('a').catch((e) => e);
    expect([isDenied(denied), isOffline(denied)]).toEqual([true, false]);
    const lost = await setup(async () => { throw new TypeError('Failed to fetch'); }).rest.get('a').catch((e) => e);
    expect([isDenied(lost), isOffline(lost)]).toEqual([false, true]);
    const broken = await setup(async () => reply(503, null)).rest.get('a').catch((e) => e);
    expect([isDenied(broken), isOffline(broken)]).toEqual([false, true]);
  });

  test('an error while renewing the session without signal counts as a lost connection', async () => {
    const rest = createRest({
      databaseURL: 'https://db.example',
      getToken: async () => { throw Object.assign(new Error('x'), { code: 'auth/network-request-failed' }); },
      request: async () => reply(200, null),
    });
    expect(isOffline(await rest.get('a').catch((e) => e))).toBe(true);
  });
});
