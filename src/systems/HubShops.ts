import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { HUB } from '@/config/hub';
import { animKey, CREATURES, type CreatureId } from '@/core/creatures';
import { bus } from '@/core/EventBus';
import { STORY } from '@/content/story';
import type { AbilityId } from '@/config/run';
import { input } from '@/systems/InputManager';
import { run } from '@/systems/RunState';
import type { GameScene } from '@/scenes/GameScene';

/** Each looks like the villager you rescue: Kamini is a woman, Dadu a man. */
const KEEPER: Record<AbilityId, CreatureId> = { speed: 'trader1', damage: 'trader3', health: 'trader2' };

interface Stall {
  shop: AbilityId;
  zone: Phaser.GameObjects.Zone;
  prompt: Phaser.GameObjects.Text;
}

/**
 * Hub shops. A shop is boarded up until its villager is rescued this run;
 * then its slice of `bg-hub-shops-open` is drawn, the trader stands at the
 * counter, and F opens the ShopScene.
 */
export class HubShops {
  private stalls: Stall[] = [];

  constructor(private scene: GameScene) {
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

      const zone = scene.add.zone(x, HUB.floorY - 40, halfWidth * 1.4, 90);
      scene.physics.add.existing(zone, true);
      const prompt = scene.add
        .text(x, HUB.floorY - 150, `${STORY.shops[shop].title}\nPress F to trade`, {
          fontFamily: GAME.FONT,
          fontSize: '13px',
          color: '#fff4c2',
          align: 'center',
          backgroundColor: '#0d1117cc',
          padding: { x: 8, y: 5 },
        })
        .setOrigin(0.5, 1)
        .setDepth(DEPTH.effects)
        .setVisible(false);
      this.stalls.push({ shop, zone, prompt });
    }
  }

  /** Returns true if it consumed the interact press. */
  update(): boolean {
    let near: Stall | undefined;
    for (const stall of this.stalls) {
      const inside = this.scene.physics.overlap(this.scene.player, stall.zone);
      stall.prompt.setVisible(inside);
      if (inside) near = stall;
    }
    if (!near || !input.consumeInteract()) return false;
    this.scene.scene.pause();
    this.scene.scene.launch(SCENES.SHOP, { shop: near.shop });
    bus.emit('run:changed', {});
    return true;
  }
}
