import { describe, expect, it } from 'vitest';
import thicket from '@/levels/thicket/thicket.json';
import { density } from '@/systems/mist';
import type { SpawnSpec } from '@/types';

const TILE = 32;
/** How far a bird sees (`BAT.sight` in Creatures.ts), px. */
const BIRD_SIGHT = 280;
/** How far it drifts up and down while it waits, px. */
const BIRD_DRIFT = 12;
/** The hero's middle above his feet, px. */
const HERO = 54;

const map = thicket.map;
const objects = thicket.objects as unknown as SpawnSpec[];
const all = (type: string) => objects.filter((o) => o.type === type);
const middle = (tile: number) => (tile + 0.5) * TILE;

/** First and last column of every pit with thorns. */
const pits = map.flatMap((row) =>
  [...row.matchAll(/t+/g)].map(({ index, 0: thorns }) => [index, index + thorns.length - 1]),
);

/** Where a false road begins: the ground he chooses on, and the coins of each of the two roads. */
const FORKS = [
  {
    name: 'the cave under the first ledge',
    from: 17,
    to: 24,
    floor: 23,
    right: ({ x, y }: SpawnSpec) => x > 20 && x < 37 && y < 20,
    wrong: ({ x, y }: SpawnSpec) => x > 24 && x < 33 && y > 20,
  },
  {
    name: 'the tunnel out of the hollow',
    from: 70,
    to: 75,
    floor: 20,
    right: ({ x, y }: SpawnSpec) => x > 75 && x < 87 && y < 17,
    wrong: ({ x, y }: SpawnSpec) => x > 54 && x < 85 && (y > 21 || (x > 75 && y > 17)),
  },
  {
    name: 'the branches over the highest block',
    from: 126,
    to: 137,
    floor: 8,
    right: ({ x, y }: SpawnSpec) => x > 125 && x < 141 && y > 5 && y < 11,
    wrong: ({ x, y }: SpawnSpec) => x > 129 && x < 140 && y < 5,
  },
  {
    name: 'the cave beside the stairs',
    from: 138,
    to: 140,
    floor: 17,
    right: ({ x, y }: SpawnSpec) => x > 137 && x < 150 && y > 17,
    wrong: ({ x, y }: SpawnSpec) => x > 127 && x < 138 && y > 13 && y < 17,
  },
];

/** It may confuse the player in the fog, but it must not punish him for a wrong turn. */
describe('the Black Thicket', () => {
  it('has birds, slimes and mimics, but no rats', () => {
    expect(all('enemy.rat')).toEqual([]);
    expect(all('enemy.slime').length).toBeGreaterThan(0);
    expect(all('enemy.mimic').length).toBeGreaterThan(0);
    const birds = all('enemy.bat');
    expect(birds.length).toBeGreaterThan(all('enemy.slime').length);
    expect(birds.filter(({ once }) => !once)).toEqual([]);
  });

  it('has thorns only in the three pits with a paddle, and solid ground before and behind', () => {
    expect(pits).toHaveLength(3);
    for (const [first, last] of pits) {
      const over = all('platform.moving').filter(({ x }) => x > first && x < last);
      expect(over.length).toBeGreaterThan(0);
      // The hero is put back to solid ground only, so without it a miss costs him a long way.
      for (const x of [first - 3, first - 2, first - 1, last + 1, last + 2, last + 3]) {
        const top = map.findIndex((row) => row[x] === '#' || row[x] === '=');
        expect(map.slice(top).some((row) => row[x] === '#')).toBe(true);
      }
    }
  });

  it.each(FORKS)('ends $name in a trove of five coins', ({ right, wrong }) => {
    const trove = all('coin').filter(wrong);
    expect(trove).toHaveLength(5);
    for (const a of trove) {
      for (const b of trove) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(2);
    }
    expect(all('coin').filter(right).length).toBeGreaterThan(5);
  });

  it.each(FORKS)('shows more coins on the right road than on $name', (fork) => {
    const { from, to, floor } = fork;
    for (const thick of [0, 0.25, 0.5, 0.75, 1]) {
      for (let column = from; column <= to; column++) {
        /** How many coins of a road he sees: one half hidden by the fog counts as half a coin. */
        const seen = (road: (spawn: SpawnSpec) => boolean) =>
          [...all('coin'), ...all('gem')].filter(road).reduce((sum, { x, y }) => {
            if (y === floor - 1 && x <= column) return sum; // he took it on his way here
            const away = Math.hypot(middle(x) - middle(column), middle(y) - (floor * TILE - HERO));
            return sum + 1 - density(away, thick);
          }, 0);
        const where = `column ${column}, fog ${thick}`;
        expect(seen(fork.right), where).toBeGreaterThan(seen(fork.wrong));
      }
    }
  });

  it('lets no bird see a hero on the ground of the boss', () => {
    const [boss] = all('boss.son3');
    const row = map.findIndex((line, y) => y > boss.y && line[boss.x] === '#');
    const left = map[row - 1].lastIndexOf('#', boss.x) + 1;
    for (const { x, y } of all('enemy.bat')) {
      const away = Math.hypot(left * TILE - middle(x), row * TILE - HERO - middle(y));
      expect(away, `bird at ${x}`).toBeGreaterThan(BIRD_SIGHT + BIRD_DRIFT);
    }
  });

  it('lets no bird see a hero who rides a paddle', () => {
    for (const { x, y, dx } of all('platform.moving')) {
      const [from, to] = [middle(x), middle(x) + Number(dx) * TILE].sort((a, b) => a - b);
      const [left, right] = [from - 48, to + 48]; // half a paddle
      const hero = middle(y) - 9 - HERO;
      for (const bird of all('enemy.bat')) {
        const [bx, by] = [middle(bird.x), middle(bird.y)];
        const near = Math.max(left, Math.min(right, bx));
        expect(Math.hypot(near - bx, hero - by), `bird at ${bird.x}`).toBeGreaterThan(BIRD_SIGHT);
      }
    }
  });
});
