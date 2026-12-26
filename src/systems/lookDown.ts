import { GAME } from '@/config/game';

/** This much of the ground below shows, px. */
const GROUND_SHOWN = 14;
/** The hero's feet stay at least this far below the top of the screen, so that no bar covers him, px. */
const FEET = 110;
/** In the fall the camera runs ahead of him by this factor, or he would see the ground too late. */
const AHEAD = 1.3;
/** The camera begins to look down `from` px before the edge, and has done so `within` px later. */
const LEAN = { from: 9 * GAME.TILE_SIZE, within: 3 * GAME.TILE_SIZE };

/** The last drop, px. `floor` is the ground below it. */
export interface Drop {
  edge: number;
  top: number;
  floor: number;
}

/**
 * How far the camera looks below the hero at the last drop: he is at the top of the screen, there and
 * while he falls, until the ground is in view. `y` is what the camera follows, `standing` the same
 * while he stands on the edge, and `slack` how far it may move before the camera does. Phaser-free.
 */
export function lookDown(
  { edge, top, floor }: Drop,
  x: number,
  y: number,
  standing: number,
  slack: number,
): number {
  const lean = Math.min(1, Math.max(0, (x - (edge - LEAN.from)) / LEAN.within));
  const low = Math.max(y, standing); // in a jump the camera rises with him
  // Before the edge the camera waits where he will stand. Only a fall takes it further down.
  const feet = x < edge ? top : top + (low - standing) * AHEAD;
  const middle = Math.min(floor + GROUND_SHOWN, feet - FEET + GAME.HEIGHT) - GAME.HEIGHT / 2;
  return lean * Math.max(0, middle + slack - low);
}
