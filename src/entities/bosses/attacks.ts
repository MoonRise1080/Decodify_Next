import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { animKey, CREATURES } from '@/core/creatures';
import type { GameScene } from '@/scenes/GameScene';
import type { Arena } from '@/systems/Arena';
import { run } from '@/systems/RunState';

/** Over the Thicket's darkness, so warnings and shockwaves are always seen. */
export const GLOW_DEPTH = DEPTH.effects + 6;

/**
 * A ghost rises `start` px from the middle of the boss, harmless for `riseMs`, and then runs
 * just slower than the hero (265 px/s): he can jump it, dodge through it, or run if he has room.
 */
export const WAVE = {
  start: 50,
  riseMs: 150,
  speed: 260,
  range: 620,
  damage: 1,
  height: CREATURES.spirit.body.h,
};

/** Hurt the hero if he is inside `area` (world px). He can still dodge or be invulnerable. */
export function hurtHeroIn(
  game: GameScene,
  area: Phaser.Geom.Rectangle,
  fromX: number,
  damage: number,
): void {
  if (run.invincible) return; // judge mode
  const hero = game.player;
  const { x, y, width, height } = hero.body;
  const box = new Phaser.Geom.Rectangle(x, y, width, height);
  if (!Phaser.Geom.Intersects.RectangleToRectangle(area, box)) return;
  if (hero.hurt(fromX, game.time.now)) game.damagePlayer(damage);
}

/**
 * A shockwave: a spirit of the curse racing along the ground of the arena.
 * Jump over it, or dodge through it.
 */
export class Shockwave extends Phaser.GameObjects.Sprite {
  private age = 0;
  private travelled = 0;

  constructor(
    private readonly game: GameScene,
    x: number,
    private readonly arena: Arena,
    private readonly dir: number,
  ) {
    const art = CREATURES.spirit;
    super(game, x, arena.floor, art.key, 0);
    this.setOrigin(0.5, (art.body.y + art.body.h) / art.frame)
      .setFlipX(dir < 0)
      .setDepth(GLOW_DEPTH);
    game.add.existing(this);
    this.play(animKey('spirit'));
    this.setAlpha(0);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.age += Math.min(delta, 50);
    this.setAlpha(Math.min(1, this.age / WAVE.riseMs));
    if (this.age < WAVE.riseMs) return;
    const step = (WAVE.speed * Math.min(delta, 50)) / 1000;
    this.x += this.dir * step;
    this.travelled += step;
    const { left, right } = this.arena;
    if (this.travelled > WAVE.range || this.x < left || this.x > right) {
      this.destroy();
      return;
    }
    const { w, h } = CREATURES.spirit.body;
    const area = new Phaser.Geom.Rectangle(this.x - w / 2, this.y - h, w, h);
    hurtHeroIn(this.game, area, this.x, WAVE.damage);
  }
}
