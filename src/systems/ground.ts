/**
 * Which picture of the ground sheet a tile gets, from the tiles around it, so that edges and
 * corners fit whatever shape a map has. Phaser-free.
 *
 * The frame number is a sum of bits, one per neighbour that is ground too. A corner only counts
 * when both sides next to it are ground; otherwise it is out in the open anyway.
 */
const SIDES = { n: 1, e: 4, s: 16, w: 64 } as const;
const CORNERS = [
  { bit: 2, dx: 1, dy: -1, between: SIDES.n | SIDES.e },
  { bit: 8, dx: 1, dy: 1, between: SIDES.s | SIDES.e },
  { bit: 32, dx: -1, dy: 1, between: SIDES.s | SIDES.w },
  { bit: 128, dx: -1, dy: -1, between: SIDES.n | SIDES.w },
];

/** Ground on every side. */
export const GROUND_INSIDE = 255;

/** `isGround(dx, dy)`: is the tile that many columns and rows away ground? */
export function groundFrame(isGround: (dx: number, dy: number) => boolean): number {
  let frame = 0;
  if (isGround(0, -1)) frame |= SIDES.n;
  if (isGround(1, 0)) frame |= SIDES.e;
  if (isGround(0, 1)) frame |= SIDES.s;
  if (isGround(-1, 0)) frame |= SIDES.w;
  for (const { bit, dx, dy, between } of CORNERS) {
    if ((frame & between) === between && isGround(dx, dy)) frame |= bit;
  }
  return frame;
}

/** Frame of a thin platform: whether it goes on to the left and to the right. */
export function platformFrame(left: boolean, right: boolean): number {
  return (left ? 1 : 0) + (right ? 2 : 0);
}
