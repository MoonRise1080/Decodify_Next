import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { GameScene } from '@/scenes/GameScene';

/** How far the hero sees, px: enough to see a boss before he wakes (`wake` in content/bosses.ts). */
const SIGHT = 230;

/** Deep-forest darkness: only a circle of light around the hero is visible. */
export class Darkness {
  private shade: Phaser.GameObjects.Rectangle;
  private light: Phaser.GameObjects.Graphics;

  constructor(private scene: GameScene, radius = SIGHT) {
    this.shade = scene.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x020604, 0.88)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.effects + 5);
    this.light = scene.make.graphics({}, false);
    this.light.fillStyle(0xffffff, 1);
    this.light.fillCircle(0, 0, radius);
    const mask = this.light.createGeometryMask();
    mask.setInvertAlpha(true);
    this.shade.setMask(mask);
  }

  update(): void {
    const p = this.scene.player;
    this.light.setPosition(p.x, p.y);
  }
}
