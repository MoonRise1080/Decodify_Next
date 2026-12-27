import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';

/** Size of `hud/health.png`. */
const WIDTH = 198;
const HEIGHT = 12;

/**
 * The hero's health: always equally long, with a line between the hearts and the number on it.
 *
 * The golden strip slides out to the left as he loses hearts, so that its bright end always shows
 * how much is left. Without the art it is a plain bar.
 */
export class HealthBar {
  /** Where it begins, with its frame. */
  readonly left: number;
  private readonly start: number;
  private readonly fill: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle;
  private readonly lines: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;

  /** `right` is where it ends, and `y` its middle. */
  constructor(scene: Phaser.Scene, right: number, y: number) {
    this.start = right - 3 - WIDTH;
    this.left = this.start - 3;
    scene.add
      .rectangle(this.start + WIDTH / 2, y, WIDTH + 6, HEIGHT + 6, 0x0b0508, 0.9)
      .setStrokeStyle(2, 0x904213) // the darkest brown of the strip
      .setDepth(DEPTH.hud);
    this.fill = scene.textures.exists('hud-health')
      ? scene.add.image(0, y, 'hud-health')
      : scene.add.rectangle(0, y, WIDTH, HEIGHT, 0xff8ba5);
    this.fill.setOrigin(0, 0.5).setDepth(DEPTH.hud);
    this.lines = scene.add.graphics({ x: this.start, y: y - HEIGHT / 2 }).setDepth(DEPTH.hud);
    this.label = scene.add
      .text(this.start + WIDTH / 2, y, '', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        color: '#ffffff',
        stroke: '#0b0508',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);
  }

  show(hp: number, max: number): void {
    const length = Math.round((WIDTH * hp) / max);
    const gone = WIDTH - length;
    this.fill.setX(this.start - gone).setVisible(length > 0);
    if (this.fill instanceof Phaser.GameObjects.Image) this.fill.setCrop(gone, 0, length, HEIGHT);
    else this.fill.setX(this.start).setSize(length, HEIGHT);

    this.lines.clear().fillStyle(0x0b0508, 0.7);
    for (let heart = 1; heart < max; heart++) {
      this.lines.fillRect(Math.round((WIDTH * heart) / max), 0, 1, HEIGHT);
    }
    this.label.setText(`${hp}/${max}`);
  }
}
