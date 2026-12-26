import { kindForChar } from '@/data/legend';
import { STORY } from '@/content/story';
import type { LevelDef, SpawnSpec } from '@/types';

/**
 * A level that was already cleared this run: no captive and no gem, and the
 * boss's shadow in his place. A portal back to the village stands where the
 * captive was, open from the start, so the fight is optional. Everything is
 * derived from the level's objects, so it keeps working when a map changes.
 * Phaser-free.
 */
export function revisitLevel(def: LevelDef): LevelDef {
  const objects = def.objects ?? [];
  const boss = objects.find((o) => o.type.startsWith('boss.'));
  const captive = objects.find((o) => o.type === 'captive');
  const kept = objects.filter((o) => o !== boss && o !== captive && o.type !== 'gem');

  // Where the captive stood; without one (the Keep), past the boss.
  const candidates = [
    captive && { x: captive.x, y: captive.y },
    boss && { x: boss.x + 8, y: boss.y },
    boss && { x: boss.x, y: boss.y },
    def.playerStart,
  ];
  let portal: SpawnSpec | undefined;
  for (const spot of candidates) {
    const y = spot && floorTile(def, spot.x, spot.y);
    if (!spot || y === undefined) continue;
    portal = { type: 'portal.return', x: spot.x, y };
    break;
  }

  // Beating Haradhon ends the run, so only the sons leave a shadow.
  const shadow = boss && boss.type !== 'boss.haradhon' ? { ...boss, shadow: true } : undefined;

  return {
    ...def,
    hint: STORY.revisit,
    objects: [...kept, ...(shadow ? [shadow] : []), ...(portal ? [portal] : [])],
  };
}

/** The empty tile resting on the first solid ground at or below (x, y), if any. */
function floorTile(def: LevelDef, x: number, y: number): number | undefined {
  const kind = (row: number) => kindForChar(def, def.map[row]?.[x] ?? '.');
  if (kind(y)) return undefined;
  for (let row = y + 1; row < def.map.length; row++) {
    const below = kind(row);
    if (below) return below === 'solid' ? row - 1 : undefined;
  }
  return undefined;
}
