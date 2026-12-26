import { describe, expect, it } from 'vitest';
import { GAME } from '@/config/game';
import { BOSSES } from '@/content/bosses';
import keep from '@/levels/keep/keep.json';
import { findArena } from '@/systems/Arena';
import { lookDown } from '@/systems/lookDown';
import type { SpawnSpec } from '@/types';

const T = GAME.TILE_SIZE;
/** The bar at the top of the screen, px. */
const BAR = 54;
/** From the hero's feet to the top of his head, and to what the camera follows, px. */
const HERO = { head: 52, middle: 54 };
/** Half of the camera's dead zone (`setupCamera` in GameScene.ts), px. */
const SLACK = 45;

const map = keep.map;
const objects = keep.objects as unknown as SpawnSpec[];
const all = (type: string) => objects.filter((o) => o.type.startsWith(type));
/** The row of the highest solid ground in a column. */
const top = (column: number) => map.findIndex((row) => row[column] === '#');

const edge = keep.lastDrop.x;
const [boss] = all('boss.');
const solid = (px: number, py: number) => map[Math.floor(py / T)]?.[Math.floor(px / T)] === '#';
const arena = findArena(solid, (boss.x + 0.5) * T, (boss.y + 0.5) * T, 64);
/** First and last column of the empty walk: from the foot of the drop until Haradhon wakes. */
const walk = [edge + 1, boss.x - Math.ceil(BOSSES.haradhon.wake / T)];

describe("Haradhon's Keep", () => {
  it('has two hordes of slimes, a mimic with the second, and nobody else', () => {
    const slimes = all('enemy.slime');
    const [mimic, ...more] = all('enemy.mimic');
    expect(more).toEqual([]);
    expect(all('enemy.')).toHaveLength(slimes.length + 1);
    const floors = slimes.map(({ x }) => top(x));
    const second = floors.filter((row) => row === top(mimic.x));
    expect(new Set(floors).size).toBe(2);
    expect(second.length).toBeGreaterThan(2);
    expect(floors.length - second.length).toBeGreaterThan(2);
  });

  // All over the same ground they pile up, and push each other into walls and over edges.
  it('gives every slime a place of its own, away from walls, edges and landings', () => {
    /** Half the width of a slime, and how far a mimic strays (`MIMIC` in Creatures.ts), in tiles. */
    const [half, mimic] = [0.7, 1.5];
    const places = all('enemy.').map(({ x, y, strays = mimic }) => {
      const reach = Number(strays) + half;
      return { y, left: x + 0.5 - reach, right: x + 0.5 + reach };
    });
    for (const place of places) {
      const others = places.filter((o) => o !== place && o.y === place.y);
      for (const { left, right } of others)
        expect(right < place.left || left > place.right).toBe(true);
      // Two free tiles on each side. By the pit he waits there for the paddle.
      for (let x = Math.floor(place.left) - 2; x <= place.right + (place.y > 15 ? 2 : 1); x++)
        expect(top(x), `column ${x}`).toBe(place.y + 1);
    }
  });

  // A slime hops one tile, also from the back of another. Two are too high for it.
  it('keeps both hordes away from where the hero lands, and from the last drop', () => {
    const floors = [...new Set(all('enemy.').map(({ x }) => top(x)))];
    for (const row of floors) {
      const { x } = all('enemy.').find((o) => top(o.x) === row)!;
      let [left, right] = [x, x];
      while (top(left - 1) === row) left--;
      while (top(right + 1) === row) right++;
      expect(top(left - 1), 'the ledge he lands on').toBe(row - 2);
      if (right + 1 < edge && top(right + 1) < row) expect(top(right + 1), 'the lip').toBe(row - 2);
      else expect(top(right + 1), 'the pit').toBeGreaterThan(row);
    }
  });

  it('has a paddle over every pit, and solid ground before and behind', () => {
    const pits = map.flatMap((row) =>
      [...row.matchAll(/\^+/g)].map(({ index, 0: s }) => [index, index + s.length - 1]),
    );
    expect(pits).toHaveLength(2);
    for (const [first, last] of pits) {
      const over = all('platform.moving').filter(({ x }) => x > first && x < last);
      expect(over.length).toBeGreaterThan(0);
      for (const side of [-3, -1]) expect(top(first + side)).toBeLessThan(top(first));
      for (const side of [1, 3]) expect(top(last + side)).toBeLessThan(top(last));
      for (const { x } of all('gem')) expect(x < first - 5 || x > last + 5).toBe(true);
    }
  });

  it('leaves the walk to Haradhon empty, and the last of it without light', () => {
    const [first, last] = walk;
    expect(last - first).toBeGreaterThan(20);
    for (let x = first; x <= last; x++) expect(top(x)).toBe(top(first));
    // It is part of his ground. Behind a step the hero would be safe from him, and he off the screen.
    expect(arena).toMatchObject({ left: first * T, leftEnd: 'wall', rightEnd: 'wall' });
    const there = objects.filter(({ x, y }) => x > first + 8 && x <= last && y > top(edge));
    expect(there.length).toBeGreaterThan(0);
    expect(there.filter(({ type }) => type !== 'decor')).toEqual([]);
    const lights = there.filter(({ kind }) => kind === 'torch').map(({ x }) => x);
    expect(last - Math.max(...lights)).toBeGreaterThan(5);
  });
});

describe('the last drop', () => {
  const drop = { edge: (edge + 1) * T, top: top(edge) * T, floor: top(edge + 1) * T };
  const standing = drop.top - HERO.middle;
  const down = (x: number, y: number) => lookDown(drop, x, y, standing, SLACK);

  it('begins on the tile the level names', () => {
    expect(keep.lastDrop.y).toBe(top(edge) - 1);
  });

  /** Top of the screen once the camera has come to rest. It stops at the end of its dead zone. */
  const scroll = (x: number, y: number) => y + down(x, y) - SLACK - GAME.HEIGHT / 2;

  it('shows the hero below the bar, and as much of the drop as fits', () => {
    const above = scroll(drop.edge - 8, standing);
    expect(drop.top - HERO.head - above).toBeGreaterThan(BAR);
    expect(above + GAME.HEIGHT - drop.top).toBeGreaterThan(13 * T);
    // Also while he is still on the ground of the horde, two tiles lower: it waits for him there.
    expect(scroll(drop.edge - 3 * T, standing + 2 * T)).toBeCloseTo(above);
  });

  it('runs ahead of him, so that the ground is in view long before he lands', () => {
    const half = standing + (drop.floor - drop.top) / 2;
    expect(scroll(drop.edge + 4 * T, half) + GAME.HEIGHT).toBeGreaterThan(drop.floor);
  });

  it('is long, and nothing at its foot can hurt', () => {
    expect(drop.floor - drop.top).toBeGreaterThanOrEqual(18 * T); // 0.9 s
    const below = map.map((row) => row.slice(edge + 1, boss.x)).join('');
    expect(below).not.toMatch(/[^.#]/);
  });

  it('looks down only near the edge, and no more once he is below', () => {
    expect(down(drop.edge - 12 * T, standing)).toBe(0);
    expect(down(drop.edge + 4 * T, drop.floor - HERO.middle)).toBe(0);
  });
});
