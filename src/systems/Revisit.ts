import { kindForChar } from '@/data/legend';
import { STORY } from '@/content/story';
import type { LevelDef, SpawnSpec } from '@/types';

/** Extra enemies stand at these tile offsets from where the boss was. */
const EXTRA_OFFSETS = [-16, -12, -8, -4, 0, 4];
/** Keep this many tiles around the return portal free of extra enemies. */
const PORTAL_CLEARANCE = 5;
/** Flyers start this many tiles above the ground. */
const FLYER_HEIGHT = 5;

/**
 * A level that was already cleared this run: no boss, no captive and no gem.
 * Extra enemies (of the level's own kinds) hold the boss's arena, and a portal
 * back to the village stands where the captive was. Everything is derived from
 * the level's objects, so it keeps working when a map changes. Phaser-free.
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

  const kinds = [...new Set(kept.map((o) => o.type).filter((t) => t.startsWith('enemy.')))];
  const extras: SpawnSpec[] = [];
  if (boss && kinds.length > 0) {
    EXTRA_OFFSETS.forEach((offset, i) => {
      const x = boss.x + offset;
      const y = floorTile(def, x, boss.y);
      if (y === undefined) return;
      if (portal && Math.abs(portal.x - x) < PORTAL_CLEARANCE) return;
      const type = kinds[i % kinds.length]!;
      extras.push({ type, x, y: type === 'enemy.bat' ? y - FLYER_HEIGHT : y });
    });
  }

  return {
    ...def,
    hint: STORY.revisit,
    objects: [...kept, ...extras, ...(portal ? [portal] : [])],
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
