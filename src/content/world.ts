import { registerEntity } from '@/core/Registry';
import { GAME } from '@/config/game';
import type { AbilityId } from '@/config/run';
import { BOSSES, type BossId } from '@/content/bosses';
import { Boss } from '@/entities/bosses/Boss';
import { Haradhon } from '@/entities/bosses/Haradhon';
import { Captive } from '@/entities/Captive';
import { Bat, Mimic, PassingBat, Rat, Slime } from '@/entities/enemies/Creatures';
import { createDecor } from '@/entities/Decor';
import { Gem } from '@/entities/Gem';
import { Portal } from '@/entities/Portal';
import { getLevel } from '@/levels/worlds';
import { STORY } from '@/content/story';

/** Level content: creatures, bosses, captives, gems and the way home. */

// `{ "type": "enemy.slime", "strays": 1 }`: it stays within that many tiles of its place.
registerEntity('enemy.slime', (scene, spec) => {
  const strays = spec.strays === undefined ? undefined : Number(spec.strays) * GAME.TILE_SIZE;
  return new Slime(scene, spec.x, spec.y, strays);
});
registerEntity('enemy.rat', (scene, spec) => new Rat(scene, spec.x, spec.y));
// `{ "type": "enemy.bat", "once": true }`: it swoops a single time and is gone.
registerEntity('enemy.bat', (scene, spec) =>
  spec.once ? new PassingBat(scene, spec.x, spec.y) : new Bat(scene, spec.x, spec.y),
);
registerEntity('enemy.mimic', (scene, spec) => new Mimic(scene, spec.x, spec.y));

registerEntity('gem', (scene, spec) => new Gem(scene, spec.x, spec.y));

// `{ "type": "decor", "kind": "torch" }`: any `decor-<kind>` in config/assets.ts.
registerEntity('decor', (scene, spec) =>
  createDecor(scene, spec.x, spec.y, String(spec.kind ?? '')),
);

for (const id of Object.keys(BOSSES) as BossId[]) {
  registerEntity(`boss.${id}`, (scene, spec) =>
    id === 'haradhon'
      ? new Haradhon(scene, spec.x, spec.y)
      : new Boss(scene, spec.x, spec.y, id, spec.shadow ? 'shadow' : 'boss'),
  );
}

// Way back to the village from a cleared level (placed by systems/Revisit).
registerEntity(
  'portal.return',
  (scene, spec) =>
    new Portal(scene, spec.x, spec.y, {
      level: 'hub',
      name: STORY.hub.name,
      locked: false,
      peek: getLevel('hub'),
    }),
);

// `{ "type": "captive", "shop": "speed" | "damage" | "health" }`
registerEntity('captive', (scene, spec) => {
  const shop = (['speed', 'damage', 'health'] as AbilityId[]).includes(spec.shop as AbilityId)
    ? (spec.shop as AbilityId)
    : 'speed';
  const captive = new Captive(scene, spec.x, spec.y, shop);
  scene.captives.push(captive);
  return captive;
});
