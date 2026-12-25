import { describe, expect, it } from 'vitest';
import ghat from '@/levels/ghat/ghat.json';
import grove from '@/levels/grove/grove.json';
import keep from '@/levels/keep/keep.json';
import thicket from '@/levels/thicket/thicket.json';
import { revisitLevel } from '@/systems/Revisit';
import type { LevelDef } from '@/types';

const LEVELS = [ghat, grove, thicket, keep] as unknown as LevelDef[];
const ofType = (def: LevelDef, prefix: string) =>
  (def.objects ?? []).filter((o) => o.type.startsWith(prefix));

describe.each(LEVELS.map((def) => [def.id, def] as const))('revisiting %s', (_id, def) => {
  const again = revisitLevel(def);
  const tile = (x: number, y: number) => def.legend[def.map[y]?.[x] ?? '.'];

  it('has no boss, captive or gem, and leaves the original level untouched', () => {
    for (const type of ['boss.', 'captive', 'gem']) expect(ofType(again, type)).toEqual([]);
    expect(ofType(def, 'boss.')).toHaveLength(1);
    expect(ofType(again, 'coin')).toEqual(ofType(def, 'coin'));
  });

  it('adds enemies of the level’s own kinds, in open space', () => {
    const before = ofType(def, 'enemy.');
    const added = ofType(again, 'enemy.').slice(before.length);
    expect(added.length).toBeGreaterThanOrEqual(4);
    for (const enemy of added) {
      expect(before.map((o) => o.type)).toContain(enemy.type);
      expect(tile(enemy.x, enemy.y)).toBeUndefined();
      if (enemy.type !== 'enemy.bat') expect(tile(enemy.x, enemy.y + 1)).toBe('solid');
    }
  });

  it('has one return portal standing on solid ground', () => {
    const portals = ofType(again, 'portal.return');
    expect(portals).toHaveLength(1);
    const { x, y } = portals[0]!;
    expect(tile(x, y)).toBeUndefined();
    expect(tile(x, y + 1)).toBe('solid');
  });
});
