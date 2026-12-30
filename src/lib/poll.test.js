import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createPoller } from './poll.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('createPoller', () => {
  test('asks at once and then at the current pace', async () => {
    const run = vi.fn(async () => {});
    let delay = 30;
    const poller = createPoller({ run, delay: () => delay, isActive: () => true });
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
    delay = 10;
    await vi.advanceTimersByTimeAsync(30);
    expect(run).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(20);
    expect(run).toHaveBeenCalledTimes(4);
    poller.stop();
  });

  test('does not ask while the app is hidden, and does as soon as it is back', async () => {
    const run = vi.fn(async () => {});
    let active = false;
    const poller = createPoller({ run, delay: () => 10, isActive: () => active });
    await vi.advanceTimersByTimeAsync(100);
    expect(run).not.toHaveBeenCalled();
    active = true;
    poller.refresh();
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
    poller.stop();
  });

  test('never overlaps: a refresh during a question asks again when it ends', async () => {
    let finish;
    const run = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    const poller = createPoller({ run, delay: () => 1000, isActive: () => true });
    poller.refresh();
    poller.refresh();
    expect(run).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(2);
    poller.stop();
  });

  test('stops for good', async () => {
    const run = vi.fn(async () => {});
    const poller = createPoller({ run, delay: () => 10, isActive: () => true });
    await vi.advanceTimersByTimeAsync(0);
    poller.stop();
    poller.refresh();
    await vi.advanceTimersByTimeAsync(100);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
