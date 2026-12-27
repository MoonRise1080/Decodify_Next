import { DEPTH, GAME, SCENES } from '@/config/game';
import { HUB } from '@/config/hub';
import { animKey, CREATURES, type CreatureId } from '@/core/creatures';
import { STORY } from '@/content/story';
import type { AbilityId } from '@/config/run';
import { HubSpot, openWindow } from '@/systems/HubSpot';
import { run } from '@/systems/RunState';
import type { GameScene } from '@/scenes/GameScene';

/** Each looks like the villager you rescue: Kamini is a woman, Dadu a man. */
const KEEPER: Record<AbilityId, CreatureId> = { speed: 'trader1', damage: 'trader3', health: 'trader2' };

/**
 * Hub shops. A shop is boarded up until its villager is rescued this run;
 * then its slice of `bg-hub-shops-open` is drawn, the trader stands at the
 * counter, and F opens the ShopScene.
 */
export class HubShops {
  private stalls: HubSpot[] = [];

  constructor(scene: GameScene) {
    for (const shop of ['speed', 'damage', 'health'] as AbilityId[]) {
      if (!run.isShopOpen(shop)) continue;
      const { x, halfWidth } = HUB.shops[shop];

      if (scene.textures.exists('bg-hub-shops-open')) {
        const left = x - halfWidth - HUB.shopScreenX;
        scene.add
          .image(HUB.shopScreenX, 0, 'bg-hub-shops-open')
          .setOrigin(0)
          .setCrop(left, 0, halfWidth * 2, GAME.HEIGHT)
          .setDepth(DEPTH.background + 1);
      }

      const art = CREATURES[KEEPER[shop]];
      const keeper = scene.add
        .sprite(x, HUB.floorY, art.key, 0)
        .setOrigin(0.5, 1)
        .setDepth(DEPTH.npcs);
      keeper.y += art.frame - (art.body.y + art.body.h);
      if (scene.anims.exists(animKey(KEEPER[shop]))) keeper.play(animKey(KEEPER[shop]));

      this.stalls.push(
        new HubSpot(scene, {
          x,
          width: halfWidth * 1.4,
          promptY: 150,
          prompt: `${STORY.shops[shop].title}\nPress F to trade`,
          use: () => openWindow(scene, SCENES.SHOP, { shop }),
        }),
      );
    }
  }

  /** Returns true if it consumed the interact press. */
  update(): boolean {
    return this.stalls.map((stall) => stall.update()).includes(true);
  }
}
