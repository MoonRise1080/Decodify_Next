import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { GLOW_DEPTH } from '@/entities/bosses/attacks';
import type { GameScene } from '@/scenes/GameScene';

/** Red for blades and bodies, violet for the ghosts of a shockwave. */
const COLOR = { blade: 0xff3b30, ghosts: 0xc45cff };
/** The glow is drawn in steps of this many px, to match the pixel art. */
const BAND = 8;

/**
 * Shows where an attack will land while the boss winds up: a glow rising from the
 * ground that fills the area until the attack comes. The Boss passes in the same areas
 * he hits with, so what is drawn is what hurts. Drawn by code: no art needed.
 */
export class HitZone extends Phaser.GameObjects.Graphics {
  constructor(game: GameScene) {
    super(game);
    // Behind the fighters, so his wind-up stays readable; over the darkness of the Thicket.
    this.setDepth(game.levelDef.theme === 'thicket' ? GLOW_DEPTH : DEPTH.enemies - 2);
    game.add.existing(this);
  }

  /** An area hit all at once. `progress` runs from 0 to 1, when the hit lands. */
  area({ x, y, width, height }: Phaser.Geom.Rectangle, progress: number): void {
    const bottom = y + height;
    for (let up = 0; up < height; up += BAND) {
      const band = Math.min(BAND, height - up);
      const filled = up < height * progress;
      this.fillStyle(COLOR.blade, (filled ? 0.42 : 0.16) * (1 - (0.7 * up) / height));
      this.fillRect(x, bottom - up - band, width, band);
    }
    this.lineStyle(3, COLOR.blade, 0.9).lineBetween(x, bottom - 1, x + width, bottom - 1);
    // Corners, so the reach and the height are exact without a hard box.
    this.lineStyle(2, COLOR.blade, 0.9);
    const arm = 10;
    for (const [cx, dx] of [
      [x + 1, arm],
      [x + width - 1, -arm],
    ] as const) {
      this.lineBetween(cx, y + 1, cx + dx, y + 1);
      this.lineBetween(cx, y, cx, y + arm);
      this.lineBetween(cx, bottom, cx, bottom - arm);
    }
  }

  /** The way he will run, or his ghosts will: a strip on the ground with arrows. */
  lane(from: number, to: number, floor: number, height: number, kind: 'blade' | 'ghosts'): void {
    const dir = Math.sign(to - from);
    const left = Math.min(from, to);
    const width = Math.abs(to - from);
    const color = COLOR[kind];
    for (let up = 0; up < height; up += BAND) {
      const band = Math.min(BAND, height - up);
      this.fillStyle(color, 0.22 * (1 - (0.8 * up) / height));
      this.fillRect(left, floor - up - band, width, band);
    }
    this.lineStyle(3, color, 0.8).lineBetween(from, floor - 1, to, floor - 1);
    const arrow = Math.min(8, height / 3);
    const y = floor - height / 2;
    this.lineStyle(3, color, 0.6);
    for (let x = from + dir * 28; (to - x) * dir > 12; x += dir * 48) {
      this.lineBetween(x, y - arrow, x + dir * arrow, y);
      this.lineBetween(x + dir * arrow, y, x, y + arrow);
    }
  }

  /** The way through the air to where he will come down. */
  path(x: number, y: number, toX: number, toY: number, width: number): void {
    this.lineStyle(width, COLOR.blade, 0.12).lineBetween(x, y, toX, toY);
  }
}
