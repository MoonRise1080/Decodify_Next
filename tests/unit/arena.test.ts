import { describe, expect, it } from 'vitest';
import ghat from '@/levels/ghat/ghat.json';
import grove from '@/levels/grove/grove.json';
import keep from '@/levels/keep/keep.json';
import thicket from '@/levels/thicket/thicket.json';
import { findArena } from '@/systems/Arena';
import type { LevelDef } from '@/types';

const T = 32;
const LEVELS = [ghat, grove, thicket, keep] as unknown as LevelDef[];

/** The same question LevelManager.isSolidAt answers in the game. */
const solidIn = (map: string[], legend: LevelDef['legend'] = { '#': 'solid' }) => {
  return (px: number, py: number) =>
    legend[map[Math.floor(py / T)]?.[Math.floor(px / T)] ?? '.'] === 'solid';
};
const at = (tile: number) => tile * T + T / 2;

describe('findArena', () => {
  it('follows the ground until it drops away', () => {
    const map = ['..........', '..........', '..######..'];
    expect(findArena(solidIn(map), at(4), at(0), 20)).toEqual({
      left: 2 * T,
      right: 8 * T,
      floor: 2 * T,
      leftEnd: 'drop',
      rightEnd: 'drop',
    });
  });

  it('stops at walls, and at a step the boss could otherwise hop over', () => {
    const map = ['.........#', '.........#', '.#.......#', '##########'];
    expect(findArena(solidIn(map), at(5), at(2), 60)).toMatchObject({
      left: 2 * T,
      right: 9 * T,
      floor: 3 * T,
      leftEnd: 'wall',
      rightEnd: 'wall',
    });
  });

  it('treats a ceiling lower than the boss as a wall', () => {
    const map = ['###.....', '........', '........', '########'];
    expect(findArena(solidIn(map), at(5), at(2), 60).left).toBe(0);
    expect(findArena(solidIn(map), at(5), at(2), 70)).toMatchObject({
      left: 3 * T,
      leftEnd: 'wall',
    });
  });

  it('does not hang when there is no ground', () => {
    const arena = findArena(solidIn(['....', '....']), at(1), at(0), 20);
    expect(arena.right - arena.left).toBe(T);
  });

  it.each(LEVELS.map((def) => [def.id, def] as const))('leaves the %s boss alone', (_id, def) => {
    const objects = def.objects!;
    const boss = objects.find((o) => o.type.startsWith('boss.'))!;
    const arena = findArena(solidIn(def.map, def.legend), at(boss.x), at(boss.y), 64);
    const enemies = objects.filter((o) => o.type.startsWith('enemy.'));
    expect(enemies.length).toBeGreaterThan(0);
    expect(enemies.filter(({ x }) => at(x) > arena.left && at(x) < arena.right)).toEqual([]);
  });

  // A rat charges. With a second enemy beside it that is too much at once.
  it.each([ghat, grove].map((def) => [def.id, def as unknown as LevelDef] as const))(
    'leaves every rat of the %s alone on its ground',
    (_id, def) => {
      const enemies = def.objects!.filter((o) => o.type.startsWith('enemy.'));
      const rats = enemies.filter((o) => o.type === 'enemy.rat');
      expect(rats.length).toBeGreaterThan(0);
      for (const rat of rats) {
        const { left, right } = findArena(solidIn(def.map, def.legend), at(rat.x), at(rat.y), 20);
        const beside = enemies.filter(
          ({ x, y }) => at(x) > left && at(x) < right && Math.abs(y - rat.y) < 6,
        );
        expect(beside).toEqual([rat]);
      }
    },
  );

  it.each(LEVELS.map((def) => [def.id, def] as const))('gives the %s boss room', (_id, def) => {
    const boss = def.objects!.find((o) => o.type.startsWith('boss.'))!;
    const solid = solidIn(def.map, def.legend);
    const arena = findArena(solid, at(boss.x), at(boss.y), 64);
    expect(arena.right - arena.left).toBeGreaterThan(30 * T);
    expect(arena.left).toBeLessThan(at(boss.x));
    expect(arena.right).toBeGreaterThan(at(boss.x));
    for (let x = arena.left + 1; x < arena.right; x += T) {
      expect(solid(x, arena.floor + 1)).toBe(true);
      expect(solid(x, arena.floor - 1)).toBe(false);
    }
  });
});
