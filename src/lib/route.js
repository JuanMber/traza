// Fastest way between two places of a resort, down its pistes and up its lifts.
// Pure: the graph is built once from the map data, then searched for each request.
import { DIFFICULTIES } from './pistes.js';

const SAMPLE_M = 60; // a node at least this often along a piste, so pistes can meet mid-way
const LINK_END_M = 80; // the end of a piste or a lift station reaches whatever is this close
const LINK_MID_M = 25; // two pistes running this close share the snow
const MAX_CLIMB_M = 10; // nobody walks further up than this to change piste
const ACCESS_M = 300; // a restaurant or a GPS position joins the pistes within this distance
const ACCESS_OPTIONS = 4;
const WALK_MPS = 1.2;
const CHANGE_S = 15; // changing piste costs a moment: keeps the route from hopping between neighbours
const LIFT_WAIT_S = 240; // queue, gates and getting on: bulletins give no real queue times
// Average speeds of an ordinary skier, stops included. Rough on purpose.
const SKI_MPS = { green: 4, blue: 6, red: 7, black: 5, freeride: 4 };
const LIFT_MPS = { chair_lift: 2.5, gondola: 5, cable_car: 7, drag_lift: 2.8, magic_carpet: 0.7 };
// Lifts with cabins also take people down; chairs and drags are counted as up only.
const TWO_WAY_LIFTS = new Set(['gondola', 'cable_car']);

const UNKNOWN_DIFF = 'red'; // a piste OpenStreetMap gives no difficulty for is not assumed easy

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Places to eat and services carry a `kind` of their own: only these two are lines of the graph.
const isLine = (place) => place.kind === 'piste' || place.kind === 'lift';
const rankOf = (diff) => DIFFICULTIES.indexOf(DIFFICULTIES.includes(diff) ? diff : UNKNOWN_DIFF);
const toFlat = (points) => points.flatMap((point) => [point.x, point.z]);

/** Points of a flat [x, z, ...] line, with extra ones so none is further than `step` from the next. */
function densify(flat, step) {
  const points = [];
  for (let i = 0; i + 3 < flat.length; i += 2) {
    const [x0, z0, x1, z1] = [flat[i], flat[i + 1], flat[i + 2], flat[i + 3]];
    const parts = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step));
    for (let k = i === 0 ? 0 : 1; k <= parts; k++) {
      points.push({ x: x0 + ((x1 - x0) * k) / parts, z: z0 + ((z1 - z0) * k) / parts });
    }
  }
  return points;
}

/** Nodes grouped in square cells, to find the ones near a point without looking at all of them. */
function createGrid(nodes, cell) {
  const cells = new Map();
  const keyOf = (x, z) => `${Math.floor(x / cell)}:${Math.floor(z / cell)}`;
  for (const node of nodes) {
    const key = keyOf(node.x, node.z);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(node);
  }
  /** @returns {object[]} nodes within `radius` of the point */
  return function near(point, radius) {
    const reach = Math.ceil(radius / cell);
    const found = [];
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dz = -reach; dz <= reach; dz++) {
        const bucket = cells.get(keyOf(point.x + dx * cell, point.z + dz * cell)) ?? [];
        for (const node of bucket) if (distance(node, point) <= radius) found.push(node);
      }
    }
    return found;
  };
}

/** The nearest node of every other line within reach of a node: where one can change line. */
function linksFrom(node, near) {
  const reach = node.end ? LINK_END_M : LINK_MID_M;
  const best = new Map();
  for (const other of near(node, LINK_END_M)) {
    if (other.line === node.line) continue;
    const metres = distance(node, other);
    if (metres > (other.end ? LINK_END_M : reach)) continue;
    if (!best.has(other.line) || metres < best.get(other.line).metres) best.set(other.line, { other, metres });
  }
  return [...best.values()];
}

/** Adds the downhill edges of one piste and returns its nodes. */
function addPiste(piste, addNode) {
  const own = [];
  for (const flat of piste.lines) {
    const points = densify(flat, SAMPLE_M);
    if (points.length < 2) continue;
    const chain = addNode.line(points);
    // Pistes are skied downhill, whichever way the line was drawn.
    const downhill = chain[0].y >= chain[chain.length - 1].y ? chain : [...chain].reverse();
    for (let i = 0; i + 1 < downhill.length; i++) {
      const metres = distance(downhill[i], downhill[i + 1]);
      const seconds = metres / (SKI_MPS[piste.diff] ?? SKI_MPS[UNKNOWN_DIFF]);
      downhill[i].edges.push({ to: downhill[i + 1].index, metres, seconds, kind: 'piste', id: piste.id });
    }
    own.push(...chain);
  }
  return own;
}

/** Adds the edge (or two, for cabins) of one lift and returns its stations, or null if it has no line. */
function addLift(lift, addNode) {
  const points = densify(lift.line, Infinity);
  if (points.length < 2) return null;
  const [first, last] = addNode.line([points[0], points[points.length - 1]]);
  const upwards = first.y <= last.y ? points : [...points].reverse();
  const [bottom, top] = first.y <= last.y ? [first, last] : [last, first];
  const metres = points.slice(1).reduce((total, point, i) => total + distance(points[i], point), 0);
  const ride = lift.minutes ? lift.minutes * 60 : metres / (LIFT_MPS[lift.type] ?? LIFT_MPS.chair_lift);
  const edge = { metres, seconds: ride + LIFT_WAIT_S, kind: 'lift', id: lift.id };
  bottom.edges.push({ ...edge, to: top.index, flat: toFlat(upwards) });
  if (TWO_WAY_LIFTS.has(lift.type)) {
    top.edges.push({ ...edge, to: bottom.index, flat: toFlat([...upwards].reverse()), down: true });
  }
  return { bottom, top };
}

/**
 * @param {{pistes: object[], lifts: object[]}} data map data
 * @param {(x: number, z: number) => number} elevationAt
 * @returns {{nodes: object[], near: Function, pisteNodes: Map, liftNodes: Map}} the graph; treat as opaque
 */
export function buildRouteGraph({ pistes, lifts }, elevationAt) {
  const nodes = [];
  let lines = 0;
  const addNode = {
    /** One node per point; the first and the last are the ends of the line. */
    line(points) {
      const line = lines++;
      return points.map((point, i) => {
        const end = i === 0 || i === points.length - 1;
        const node = { index: nodes.length, x: point.x, z: point.z, y: elevationAt(point.x, point.z), line, end, edges: [] };
        nodes.push(node);
        return node;
      });
    },
  };
  const pisteNodes = new Map(pistes.map((piste) => [piste.id, addPiste(piste, addNode)]));
  const liftNodes = new Map(
    lifts.map((lift) => [lift.id, addLift(lift, addNode)]).filter(([, stations]) => stations !== null),
  );

  const near = createGrid(nodes, LINK_END_M);
  for (const node of nodes) {
    for (const { other, metres } of linksFrom(node, near)) {
      if (other.y - node.y > MAX_CLIMB_M) continue;
      node.edges.push({ to: other.index, metres, seconds: CHANGE_S + metres / WALK_MPS, kind: 'walk', id: null });
    }
  }
  return { nodes, near, pisteNodes, liftNodes };
}

/** Where a place touches the graph: [{node, metres}] (metres to walk between the place and the node). */
function anchorsOf(graph, place) {
  if (place.kind === 'piste') {
    // A piste, as origin or as destination, means its top: it is there to be skied down.
    const own = graph.pisteNodes.get(place.id) ?? [];
    const top = own.reduce((best, node) => (!best || node.y > best.y ? node : best), null);
    return top ? [{ node: top, metres: 0 }] : [];
  }
  if (place.kind === 'lift') {
    const stations = graph.liftNodes.get(place.id);
    return stations ? [{ node: stations.bottom, metres: 0 }] : [];
  }
  const byLine = new Map();
  for (const node of graph.near(place, ACCESS_M)) {
    const metres = distance(node, place);
    if (!byLine.has(node.line) || metres < byLine.get(node.line).metres) byLine.set(node.line, { node, metres });
  }
  return [...byLine.values()].sort((a, b) => a.metres - b.metres).slice(0, ACCESS_OPTIONS);
}

/** Whether a place (a feature or a bare point) touches the pistes and lifts at all. */
export const canReach = (graph, place) => anchorsOf(graph, place).length > 0;

/** Smallest-first queue of [priority, value] pairs. */
function createQueue() {
  const heap = [];
  const swap = (i, j) => {
    [heap[i], heap[j]] = [heap[j], heap[i]];
  };
  function sink() {
    for (let i = 0; ; ) {
      const left = i * 2 + 1;
      let least = i;
      if (left < heap.length && heap[left][0] < heap[least][0]) least = left;
      if (left + 1 < heap.length && heap[left + 1][0] < heap[least][0]) least = left + 1;
      if (least === i) return;
      swap(i, least);
      i = least;
    }
  }
  return {
    size: () => heap.length,
    push(priority, value) {
      let i = heap.push([priority, value]) - 1;
      while (i > 0 && heap[(i - 1) >> 1][0] > heap[i][0]) {
        swap(i, (i - 1) >> 1);
        i = (i - 1) >> 1;
      }
    },
    pop() {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length > 0) {
        heap[0] = last;
        sink();
      }
      return top;
    },
  };
}

const walkLeg = (from, to, metres) => ({
  kind: 'walk',
  id: null,
  metres,
  seconds: metres / WALK_MPS,
  flat: [from.x, from.z, to.x, to.z],
});

/** Joins consecutive stretches of the same piste (or of walking) into one leg. */
function mergeLegs(parts) {
  const legs = [];
  for (const part of parts) {
    const last = legs[legs.length - 1];
    if (part.metres === 0 && part.kind === 'walk') continue;
    if (last && last.kind === part.kind && last.id === part.id && part.kind !== 'lift') {
      legs[legs.length - 1] = {
        ...last,
        metres: last.metres + part.metres,
        seconds: last.seconds + part.seconds,
        flat: [...last.flat, ...part.flat.slice(2)],
      };
    } else {
      legs.push(part);
    }
  }
  return legs;
}

/** Dijkstra from the start anchors: the cheapest exit, and how every node was reached. */
function search(graph, starts, exits, usable) {
  const cost = new Map();
  const cameBy = new Map();
  const queue = createQueue();
  for (const { node, metres } of starts) {
    cost.set(node.index, metres / WALK_MPS);
    cameBy.set(node.index, { from: null, access: metres });
    queue.push(metres / WALK_MPS, node.index);
  }
  let best = null;
  while (queue.size() > 0) {
    const [seconds, index] = queue.pop();
    if (seconds > cost.get(index)) continue;
    if (best && seconds >= best.seconds) break;
    if (exits.has(index)) {
      const total = seconds + exits.get(index) / WALK_MPS;
      if (!best || total < best.seconds) best = { seconds: total, index };
    }
    for (const edge of graph.nodes[index].edges) {
      const next = seconds + edge.seconds;
      if (!usable(edge) || next >= (cost.get(edge.to) ?? Infinity)) continue;
      cost.set(edge.to, next);
      cameBy.set(edge.to, { from: index, edge });
      queue.push(next, edge.to);
    }
  }
  return best && { ...best, cameBy };
}

/**
 * @param {object} graph see buildRouteGraph
 * @param {object} request
 * @param {{kind: 'piste'|'lift', id: number}|{x: number, z: number}} request.from a piste (its top),
 *   a lift (its bottom station) or any point, such as a place to eat or a GPS position
 * @param {{kind: 'piste'|'lift', id: number}|{x: number, z: number}} request.to
 * @param {Set<string>} [request.closed] keys such as "piste:12" that cannot be used
 * @param {string} [request.maxDiff] hardest piste the skier accepts (one of DIFFICULTIES)
 * @param {object[]} pistes map pistes, for their difficulty
 * @returns {{seconds: number, metres: number, legs: object[]}|null} null when there is no way. Each leg is
 *   {kind: 'piste'|'lift'|'walk', id, metres, seconds, down, flat}; `down` marks a cabin ridden downhill.
 */
export function findRoute(graph, { from, to, closed = new Set(), maxDiff = 'freeride' }, pistes) {
  const hardest = DIFFICULTIES.indexOf(maxDiff);
  const diffOf = new Map(pistes.map((piste) => [piste.id, rankOf(piste.diff)]));
  const usable = (edge) => {
    if (edge.kind === 'walk') return true;
    if (closed.has(`${edge.kind}:${edge.id}`)) return false;
    return edge.kind === 'lift' || diffOf.get(edge.id) <= hardest;
  };
  const exits = new Map(anchorsOf(graph, to).map((anchor) => [anchor.node.index, anchor.metres]));
  const found = exits.size > 0 ? search(graph, anchorsOf(graph, from), exits, usable) : null;
  if (!found) return null;

  const { cameBy } = found;
  const parts = [];
  if (!isLine(to)) parts.push(walkLeg(graph.nodes[found.index], to, exits.get(found.index)));
  let index = found.index;
  for (let step = cameBy.get(index); step.from !== null; index = step.from, step = cameBy.get(index)) {
    const [a, b] = [graph.nodes[step.from], graph.nodes[index]];
    const { kind, id, metres, seconds, down = false, flat = [a.x, a.z, b.x, b.z] } = step.edge;
    parts.push({ kind, id, metres, seconds, down, flat });
  }
  if (!isLine(from)) parts.push(walkLeg(from, graph.nodes[index], cameBy.get(index).access));
  const legs = mergeLegs(parts.reverse());
  return { seconds: found.seconds, metres: legs.reduce((total, leg) => total + leg.metres, 0), legs };
}
