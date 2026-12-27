import Phaser from 'phaser';
import { DEPTH } from '@/config/game';

/**
 * Base class for anything the player can attack.
 *
 * Subclasses implement `tick(time, delta)` and get physics, death handling and
 * a squashed "defeated" animation for free.
 *
 * Adding a new enemy is three small steps — see docs/CHALLENGES.md, challenge 2.
 */
export abstract class Enemy extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  alive = true;
  points = 100;
  /** How fast the enemy patrols, px/s. */
  speed = 60;
  /** Hit points. The hero's attacks subtract their damage. */
  hp = 1;
  /** Damage dealt to the hero on contact. */
  contactDamage = 1;
  /** Coins dropped on death. */
  drop = 2;
  /** Chance that it drops a gem instead of its coins, from 0 to 1. */
  gemChance = 0;
  /** How long a non-fatal hit freezes the enemy in place, ms. */
  stunMs = 600;
  /** Nothing hits it, and it hurts nobody. */
  untouchable = false;
  private hitUntil = 0;
  private stunUntil = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, texture: string, frame = 0) {
    super(scene, x, y, texture, frame);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.enemies);
    this.body.setCollideWorldBounds(false);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.alive) return;
    if (this.stunned) {
      this.holdStill();
      return;
    }
    if (this.anims.isPaused) this.anims.resume();
    this.tick(time, delta);
  }

  /** True while a hit has frozen the enemy (it does not move or act). */
  get stunned(): boolean {
    return this.scene.time.now < this.stunUntil;
  }

  protected abstract tick(time: number, delta: number): void;

  /**
   * Take a hit. Returns true when this hit killed the enemy.
   * A short grace window stops one swing from hitting twice. Keep it below the
   * quick attack's 160 ms impact, or a Space right after another hit is lost.
   * `combo` is the hero's attack: 0 for Space, then 1, 2 and 3 for A, S and D.
   */
  hit(damage: number, fromX: number, combo = 0): boolean {
    if (!this.alive || this.untouchable || this.scene.time.now < this.hitUntil) return false;
    this.hitUntil = this.scene.time.now + 120;
    this.hp -= damage;
    if (this.hp <= 0) {
      this.kill();
      return true;
    }
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(80, () => this.active && this.clearTint());
    this.onHurt(fromX, combo);
    return false;
  }

  /**
   * A non-fatal hit stuns the enemy: it stops where it is (no knockback) and
   * its animation pauses for `stunMs`. Each hit restarts the stun. Override to
   * add behaviour, and call super to keep the stun.
   */
  protected onHurt(_fromX: number, _combo = 0): void {
    this.stunUntil = this.scene.time.now + this.stunMs;
    this.holdStill();
    if (this.anims.isPlaying) this.anims.pause();
  }

  /** Stop moving; flyers also stop falling, walkers keep gravity. */
  private holdStill(): void {
    this.body.setVelocityX(0);
    if (!this.body.allowGravity) this.body.setVelocityY(0);
  }

  /** Defeated: flatten, fade, then remove. */
  kill(): void {
    if (!this.alive) return;
    this.alive = false;
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, 0);
    this.body.setAllowGravity(false);
    this.scene.tweens.add({
      targets: this,
      scaleY: 0.15,
      alpha: 0,
      y: this.y + 10,
      duration: 160,
      onComplete: () => this.destroy(),
    });
  }
}
