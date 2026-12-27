import { describe, expect, it } from 'vitest';
import { groundRuns } from '@/systems/runs';

const rows = (map: string[]) =>
  map.map((row, y) => groundRuns(row.length, y, (x, ny) => map[ny]?.[x] === '#'));

describe('groundRuns', () => {
  it('makes one body of a floor, open on every side', () => {
    const all = { up: true, down: true, left: true, right: true };
    expect(rows(['.###.#'])).toEqual([
      [
        { x: 1, count: 3, ...all },
        { x: 5, count: 1, ...all },
      ],
    ]);
  });

  it('leaves no face inside a wall', () => {
    const [top, middle, bottom] = rows(['##', '##', '##']);
    expect(top).toMatchObject([{ count: 2, up: true, down: false }]);
    expect(middle).toMatchObject([{ count: 2, up: false, down: false, left: true, right: true }]);
    expect(bottom).toMatchObject([{ count: 2, up: false, down: true }]);
  });

  it('keeps the open underside of a ledge that begins on a wall', () => {
    const [ledge] = rows(['####', '##..']);
    expect(ledge).toEqual([
      { x: 0, count: 2, up: true, down: false, left: true, right: false },
      { x: 2, count: 2, up: true, down: true, left: false, right: true },
    ]);
  });
});
