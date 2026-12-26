import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { GameScene } from '@/scenes/GameScene';

/** How far the hero sees, px: enough to see a boss before he wakes (`wake` in content/bosses.ts). */
const SIGHT = 230;
/** How dark the rest is, from 0 to 1. Any less, and the pale mist of the Thicket shows its roads. */
const SHADE = 0.97;

/** Only a circle of light around the hero is visible: the Thicket, and Haradhon's attacks. */
export class Darkness {
  private shade: Phaser.GameObjects.Rectangle;
  private light: Phaser.GameObjects.Graphics;
  /** At this scale the circle is larger than the screen, wherever the hero stands. */
  private readonly wide: number;

  constructor(
    private scene: GameScene,
    radius = SIGHT,
    shade = SHADE,
  ) {
    this.shade = scene.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x020604, shade)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.effects + 5);
    this.light = scene.make.graphics({}, false);
    this.light.fillStyle(0xffffff, 1);
    this.light.fillCircle(0, 0, radius);
    const mask = this.light.createGeometryMask();
    mask.setInvertAlpha(true);
    this.shade.setMask(mask);
    this.wide = Math.hypot(GAME.WIDTH, GAME.HEIGHT) / radius;
  }

  update(): void {
    const p = this.scene.player;
    this.light.setPosition(p.x, p.y);
  }

  /** The dark closes in around the hero from the edges of the screen. */
  close(ms: number): void {
    this.update();
    this.shade.setVisible(true);
    this.light.setScale(this.wide);
    this.resize(1, ms, 'Cubic.easeOut');
  }

  /** The dark draws back, and is gone. */
  open(ms: number): void {
    this.resize(this.wide, ms, 'Cubic.easeIn', () => this.shade.setVisible(false));
  }

  private resize(scale: number, duration: number, ease: string, onComplete?: () => void): void {
    this.scene.tweens.killTweensOf(this.light);
    this.scene.tweens.add({ targets: this.light, scale, duration, ease, onComplete });
  }
}
