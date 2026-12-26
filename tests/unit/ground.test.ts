import { describe, expect, it } from 'vitest';
import { GROUND_INSIDE, groundFrame, platformFrame } from '@/systems/ground';

/** The frame of the tile in the middle of a 3x3 picture; `#` is ground. */
const frame = (...rows: string[]) => groundFrame((dx, dy) => rows[1 + dy]![1 + dx] === '#');

describe('ground tiles', () => {
  it('tells the inside from a tile that stands alone', () => {
    expect(frame('###', '###', '###')).toBe(GROUND_INSIDE);
    expect(frame('...', '.#.', '...')).toBe(0);
  });

  it('gives the floor another picture than its two ends', () => {
    const floor = frame('...', '###', '###');
    const leftEnd = frame('...', '.##', '.##');
    const rightEnd = frame('...', '##.', '##.');
    expect(new Set([floor, leftEnd, rightEnd]).size).toBe(3);
  });

  it('sees the corner where the floor meets the foot of a wall', () => {
    expect(frame('.##', '###', '###')).toBe(GROUND_INSIDE - 128);
    expect(frame('##.', '###', '###')).toBe(GROUND_INSIDE - 2);
  });

  it('ignores a corner that lies in the open', () => {
    expect(frame('#..', '.##', '.##')).toBe(frame('...', '.##', '.##'));
    expect(frame('#.#', '.#.', '#.#')).toBe(0);
  });

  it('knows the ends of a thin platform', () => {
    expect([platformFrame(false, false), platformFrame(true, false)]).toEqual([0, 1]);
    expect([platformFrame(false, true), platformFrame(true, true)]).toEqual([2, 3]);
  });
});
