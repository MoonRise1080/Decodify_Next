/** What ends an arena on one side: a wall to run into, or a drop to stay away from. */
export type ArenaEnd = 'wall' | 'drop';

/** The flat stretch of ground a boss fights on, in px. */
export interface Arena {
  left: number;
  right: number;
  /** Top of the ground. */
  floor: number;
  leftEnd: ArenaEnd;
  rightEnd: ArenaEnd;
}

/** Give up looking for ground after this many tiles (a boss placed over a pit). */
const MAX_DEPTH = 100;

/**
 * The ground under (x, y), followed both ways until it drops away or a wall
 * leaves less than `headroom` px above it. A boss that stays inside can neither
 * fall into a pit nor get lost behind a wall. Derived from the level's tiles, so
 * it keeps working when a map changes. Phaser-free.
 */
export function findArena(
  isSolid: (px: number, py: number) => boolean,
  x: number,
  y: number,
  headroom: number,
  tile = 32,
): Arena {
  const solid = (col: number, row: number) => isSolid((col + 0.5) * tile, (row + 0.5) * tile);

  const start = Math.floor(x / tile);
  const top = Math.floor(y / tile);
  let ground = top;
  while (!solid(start, ground) && ground - top < MAX_DEPTH) ground++;

  const rows = Math.ceil(headroom / tile);
  const walled = (col: number) => {
    for (let up = 1; up <= rows; up++) if (solid(col, ground - up)) return true;
    return false;
  };
  const open = (col: number) => solid(col, ground) && !walled(col);

  let first = start;
  while (open(first - 1)) first--;
  let last = start;
  while (open(last + 1)) last++;

  return {
    left: first * tile,
    right: (last + 1) * tile,
    floor: ground * tile,
    leftEnd: walled(first - 1) ? 'wall' : 'drop',
    rightEnd: walled(last + 1) ? 'wall' : 'drop',
  };
}
