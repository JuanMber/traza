// Turns the legs of a route (lib/route.js) into the few steps a skier needs to be told.
import { DIFFICULTIES } from './pistes.js';

const MIN_WALK_M = 60; // shorter walks are just changing piste
const SHORT_PISTE_M = 150; // shorter stretches of piste are links, not something to look for

const isMinor = (leg) =>
  (leg.kind === 'walk' && leg.metres < MIN_WALK_M) || (leg.kind === 'piste' && leg.metres < SHORT_PISTE_M);
const total = (parts, key) => parts.reduce((sum, part) => sum + part[key], 0);
const longest = (parts) => parts.reduce((best, part) => (part.metres > best.metres ? part : best));

/** Groups of consecutive legs that read as one instruction. */
function groupLegs(legs, nameOf) {
  const groups = [];
  let pending = []; // minor legs with no step before them to join
  const flush = () => {
    if (pending.length > 0 && total(pending, 'metres') >= MIN_WALK_M) groups.push({ parts: pending });
    pending = [];
  };
  for (const leg of legs) {
    const last = groups[groups.length - 1];
    const lastMain = last && longest(last.parts);
    if (leg.kind === 'lift') {
      flush();
      groups.push({ parts: [leg] });
    } else if (isMinor(leg)) {
      if (last && lastMain.kind !== 'lift') last.parts.push(leg);
      else pending.push(leg);
    } else if (last && leg.kind === 'piste' && lastMain.kind === 'piste' && nameOf(leg) && nameOf(leg) === nameOf(lastMain)) {
      last.parts.push(leg);
    } else {
      groups.push({ parts: [...pending, leg] });
      pending = [];
    }
  }
  flush();
  return groups;
}

/**
 * @param {object[]} legs see findRoute
 * @param {{pistes: object[], lifts: object[]}} data
 * @returns {Array<{kind: 'piste'|'lift'|'walk', id: number|null, name: string|null, diff: string|null,
 *   type: string|null, down: boolean, metres: number, seconds: number}>}
 */
export function routeSteps(legs, { pistes, lifts }) {
  const pisteOf = new Map(pistes.map((piste) => [piste.id, piste]));
  const liftOf = new Map(lifts.map((lift) => [lift.id, lift]));
  const featureOf = (leg) => (leg.kind === 'piste' ? pisteOf.get(leg.id) : liftOf.get(leg.id)) ?? null;
  const nameOf = (leg) => featureOf(leg)?.name ?? null;
  return groupLegs(legs, nameOf).map(({ parts }) => {
    const main = longest(parts);
    // The hardest stretch counts, however short: it still has to be skied.
    const diffs = parts.filter((part) => part.kind === 'piste').map((part) => DIFFICULTIES.indexOf(pisteOf.get(part.id)?.diff));
    return {
      kind: main.kind,
      id: main.id,
      name: nameOf(main),
      diff: diffs.length > 0 ? (DIFFICULTIES[Math.max(...diffs)] ?? null) : null,
      type: main.kind === 'lift' ? (featureOf(main)?.type ?? null) : null,
      down: Boolean(main.down),
      metres: total(parts, 'metres'),
      seconds: total(parts, 'seconds'),
    };
  });
}

/** "<1 min", "25 min" or "1 h 05 min". */
export function formatDuration(seconds) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return '<1 min';
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}
