import { clamp } from '@/utils/math';

/**
 * The fog of the Black Thicket in numbers, cell by cell. Phaser-free: systems/Fog shows it.
 */

/** The size of a cell, px. Fog is soft, so it needs no smaller ones. */
export const CELL = 4;
/**
 * How far the hero sees, px: here half of everything is hidden. Enough to see a boss before he wakes
 * (`wake` in content/bosses.ts).
 */
export const SIGHT = 230;
/** From clear to hidden, px, half of it on either side of `SIGHT`. */
const RIM = 120;
/** How far banks reach into the rim, and gaps out of it: 0 would make it a plain circle. */
const BANKS = 0.7;
/** A thin veil over everything near him, at the most. */
const VEIL = 0.14;
/** From dark to light, the colours of the mist painted behind the wood. Thin fog is `THIN` light. */
const COLOURS = { dark: [84, 106, 97], light: [208, 228, 216] } as const;
const THIN = 0.38;
/**
 * How dark the trunks behind the fog show in it, from 0 to 1: `near` where it begins, and less the
 * farther they are, down to `far` at `end` px. They belong to the backdrop, so they give no road away.
 */
const TRUNKS = { near: 0.75, far: 0.3, end: 480 };

/** A picture of numbers from 0 to 255. It repeats in every direction. */
export interface Pattern {
  width: number;
  height: number;
  values: Uint8Array;
}

/** A pattern, and which of its cells (with fractions) lies on the first cell of the view. */
export interface Layer {
  pattern: Pattern;
  x: number;
  y: number;
}

export interface MistView {
  columns: number;
  rows: number;
  /** The hero, in cells from the first one. */
  hero: { x: number; y: number };
  /** Two layers of banks that drift past each other. */
  banks: [Layer, Layer];
  /** The trunks behind the fog: 255 is dark. */
  trunks?: Layer;
}

/** How much the fog hides, from 0 to 1, so far from the hero, where it is `thick` from 0 to 1. */
export function density(distance: number, thick: number): number {
  const way = (distance - SIGHT) / RIM + 0.5 + (thick - 0.5) * BANKS;
  const hides = clamp(way, 0, 1);
  return Math.max(VEIL * thick * thick, hides * hides * (3 - 2 * hides));
}

/** The colours from dark to light, as the pixels of a canvas without their alpha. */
const SHADES = Uint32Array.from({ length: 256 }, (_, i) => {
  const [red, green, blue] = COLOURS.dark.map((dark, channel) =>
    Math.round(dark + ((COLOURS.light[channel]! - dark) * i) / 255),
  );
  return red! | (green! << 8) | (blue! << 16);
});

/** One row of a layer, smoothed between its cells, so that a slow drift does not jerk. */
function readRow({ pattern, x, y }: Layer, row: number, into: Float32Array): void {
  const { width, height, values } = pattern;
  const start = mod(Math.floor(y) + row, height) * width;
  const share = x - Math.floor(x);
  let at = mod(Math.floor(x), width);
  let left = values[start + at]!;
  for (let i = 0; i < into.length; i++) {
    if (++at === width) at = 0;
    const right = values[start + at]!;
    into[i] = left + (right - left) * share;
    left = right;
  }
}

/** Fill `pixels`, one number for each cell of the view. */
export function paintMist(pixels: Uint32Array, view: MistView): void {
  const { columns, rows, hero, banks, trunks } = view;
  const [near, far, wood] = [0, 1, 2].map(() => new Float32Array(columns));
  const fade = (TRUNKS.near - TRUNKS.far) / TRUNKS.end;
  for (let row = 0, i = 0; row < rows; row++) {
    readRow(banks[0], row, near!);
    readRow(banks[1], row, far!);
    if (trunks) readRow(trunks, row, wood!);
    const dy = row - hero.y;
    for (let column = 0; column < columns; column++, i++) {
      const thick = (near![column]! + far![column]!) / 510;
      const dx = column - hero.x;
      const distance = Math.sqrt(dx * dx + dy * dy) * CELL;
      const trunk = wood![column]! * (TRUNKS.near - fade * Math.min(distance, TRUNKS.end));
      const light = (THIN + (1 - THIN) * thick) * (255 - trunk);
      pixels[i] = SHADES[light | 0]! | ((density(distance, thick) * 255) << 24);
    }
  }
}

/** The remainder, never negative. */
function mod(value: number, by: number): number {
  return ((value % by) + by) % by;
}
