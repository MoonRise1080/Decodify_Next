import { registerEntity } from '@/core/Registry';
import type { AbilityId } from '@/config/run';
import { Boss, type BossId } from '@/entities/bosses/Boss';
import { Captive } from '@/entities/Captive';
import { Bat, Mimic, Rat, Slime } from '@/entities/enemies/Creatures';
import { Gem } from '@/entities/Gem';
import { Portal } from '@/entities/Portal';
import { getLevel } from '@/levels/worlds';
import { STORY } from '@/content/story';

/** Level content: creatures, bosses, captives, gems and the way home. */

registerEntity('enemy.slime', (scene, spec) => new Slime(scene, spec.x, spec.y));
registerEntity('enemy.rat', (scene, spec) => new Rat(scene, spec.x, spec.y));
registerEntity('enemy.bat', (scene, spec) => new Bat(scene, spec.x, spec.y));
registerEntity('enemy.mimic', (scene, spec) => new Mimic(scene, spec.x, spec.y));

registerEntity('gem', (scene, spec) => new Gem(scene, spec.x, spec.y));

for (const id of ['son1', 'son2', 'son3', 'haradhon'] as BossId[]) {
  registerEntity(`boss.${id}`, (scene, spec) => new Boss(scene, spec.x, spec.y, id));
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
