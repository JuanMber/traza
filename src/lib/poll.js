// Asks again and again while the app is in sight, never two questions at a time.

/**
 * @param {object} options
 * @param {() => Promise<void>} options.run one question; it handles its own errors
 * @param {() => number} options.delay pause until the next one, in ms
 * @param {() => boolean} options.isActive while false nothing is asked; call refresh() when it is back
 */
export function createPoller({ run, delay, isActive }) {
  let timer = 0;
  let isRunning = false;
  let isStopped = false;
  let isWanted = false; // someone asked for a refresh while a question was on its way

  async function ask() {
    clearTimeout(timer);
    if (isStopped || !isActive()) return;
    if (isRunning) {
      isWanted = true;
      return;
    }
    isRunning = true;
    isWanted = false;
    try {
      await run();
    } finally {
      isRunning = false;
      if (!isStopped) timer = setTimeout(ask, isWanted ? 0 : delay());
    }
  }

  ask();
  return {
    refresh: () => void ask(),
    stop() {
      isStopped = true;
      clearTimeout(timer);
    },
  };
}
