// Spanish resorts date their bulletins in local time (Europe/Madrid), with no offset.

const ZONE = 'Europe/Madrid';
const PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
});

/** Minutes that Madrid is ahead of UTC at the given instant. */
function offsetMinutes(instant) {
  const parts = Object.fromEntries(PARTS.formatToParts(new Date(instant)).map((part) => [part.type, Number(part.value)]));
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return Math.round((asUtc - instant) / 60000);
}

/**
 * ISO instant of a wall-clock time in Madrid, or null when the figures are not a date.
 * @param {{year: number, month: number, day: number, hour: number, minute: number}} clock
 */
export function madridToIso({ year, month, day, hour, minute }) {
  if (![year, month, day, hour, minute].every(Number.isInteger)) return null;
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const instant = guess - offsetMinutes(guess) * 60000;
  return Number.isFinite(instant) ? new Date(instant).toISOString() : null;
}
