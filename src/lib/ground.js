// Where a line of sight meets the ground: turns a tap on the 3D view into a place on the map.

const STEP_M = 20;
const MAX_DISTANCE_M = 80000;
const REFINE_STEPS = 12; // halves the last step down to centimetres

/**
 * @param {{sample: Function, contains: Function}} heightmap
 * @param {number[]} origin [x, y, z] of the eye, in metres
 * @param {number[]} direction unit vector
 * @returns {{x: number, z: number}|null} null for the sky or outside the map
 */
export function groundHit(heightmap, origin, direction) {
  const at = (t) => origin.map((value, axis) => value + direction[axis] * t);
  const isUnder = (t) => {
    const [x, y, z] = at(t);
    return heightmap.contains(x, z) && y <= heightmap.sample(x, z);
  };
  for (let far = STEP_M; far <= MAX_DISTANCE_M; far += STEP_M) {
    if (!isUnder(far)) continue;
    let near = far - STEP_M;
    let hit = far;
    for (let i = 0; i < REFINE_STEPS; i += 1) {
      const middle = (near + hit) / 2;
      if (isUnder(middle)) hit = middle;
      else near = middle;
    }
    const [x, , z] = at(hit);
    return { x, z };
  }
  return null;
}
