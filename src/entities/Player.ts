import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { input } from '@/systems/InputManager';
import { approach } from '@/utils/math';
import type { PlayerSpec } from '@/content/player';

export const PLAYER_ANIM = {
  idle: 'player-idle',
  run: 'player-run',
  jump: 'player-jump',
  fall: 'player-fall',
  hurt: 'player-hurt',
  death: 'player-death',
} as const;

/**
 * The reference character controller.
 *
 * The feel comes from four things working together:
 *   1. acceleration toward a target speed (not instant velocity)
 *   2. a variable-height jump (release early to cut the jump)
 *   3. coyote time (jump shortly after leaving a ledge)
 *   4. a jump buffer (press slightly before landing)
 *
 * All numbers live in src/config/physics.ts and are live-editable with `~`.
 *
 * Want your own hero? Subclass this in src/content/player.ts and override
 * `update()` — see docs/EXTENDING.md.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly spec: PlayerSpec;
  dead = false;

  private coyote = 0;
  private buffer = 0;
  private jumpCutDone = true;
  /** Until then no enemy hurts him, and until then no spikes, water or thorns do. */
  private invulnUntil = 0;
  private hazardsUntil = 0;
  /** While stunned (taking a hit) the hero ignores input and plays `hurt`. */
  private stunUntil = 0;
  private facing = 1;

  constructor(scene: Phaser.Scene, x: number, y: number, spec: PlayerSpec) {
    super(scene, x, y, spec.texture, spec.anims.idle[0] ?? 0);
    this.spec = spec;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.player);
    this.body.setSize(spec.body.width, spec.body.height);
    this.body.setOffset(spec.body.offsetX, spec.body.offsetY);
    this.body.setCollideWorldBounds(false);
    this.play(PLAYER_ANIM.idle);
  }

  /** Facing direction: 1 = right, -1 = left. */
  get direction(): number {
    return this.facing;
  }

  protected face(direction: number): void {
    this.facing = direction;
    this.setFlipX(direction < 0);
  }

  /** No enemy can hurt him. Hazards may: see `defiesHazards`. */
  isInvulnerable(time: number): boolean {
    return time < this.invulnUntil;
  }

  /** No spikes, water or thorns can hurt him. */
  defiesHazards(time: number): boolean {
    return time < this.hazardsUntil;
  }

  /** How long no enemy can hurt him after a hit, ms. Subclasses can make it longer. */
  protected get invulnMs(): number {
    return TUNING.invulnMs;
  }

  isStunned(time: number): boolean {
    return time < this.stunUntil;
  }

  /** How long the death animation plays, in ms (0 when the spec has none). */
  get deathDurationMs(): number {
    const frames = this.spec.anims.death?.length ?? 0;
    return (frames / (this.spec.frameRates?.death ?? 10)) * 1000;
  }

  private animDurationMs(frames: number[], rate = 1): number {
    return (frames.length / rate) * 1000;
  }

  /** Horizontal run speed in px/s. Subclasses can scale it (e.g. combo window). */
  protected get moveSpeed(): number {
    return TUNING.maxRun;
  }

  /** Upward jump velocity in px/s. Subclasses can scale it (e.g. combo window). */
  protected get jumpSpeed(): number {
    return TUNING.jumpVelocity;
  }

  override update(time: number, delta: number, freezeAnimation = false): void {
    if (this.dead) return;

    const dt = Math.min(delta, 40) / 1000;
    const onGround = this.body.blocked.down;

    // Terminal velocity is enforced here so the tuning panel can change it.
    this.body.setMaxVelocity(this.moveSpeed * 2.2, TUNING.maxFall);

    // --- taking a hit: no control until the hurt animation has played ----
    if (this.isStunned(time)) {
      if (onGround) {
        this.body.setVelocityX(approach(this.body.velocity.x, 0, TUNING.runDecel * dt));
      }
      input.consumeJump();
      this.setAlpha(0.45 + 0.25 * Math.sin(time / 55));
      return;
    }

    // --- coyote time + jump buffer -------------------------------------
    this.coyote = onGround ? TUNING.coyoteMs : Math.max(0, this.coyote - delta);
    if (input.consumeJump()) this.buffer = TUNING.jumpBufferMs;
    else this.buffer = Math.max(0, this.buffer - delta);

    // --- horizontal movement -------------------------------------------
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const target = dir * this.moveSpeed;
    const accel = onGround ? (dir !== 0 ? TUNING.runAccel : TUNING.runDecel) : TUNING.airAccel;
    this.body.setVelocityX(approach(this.body.velocity.x, target, accel * dt));

    if (dir !== 0) this.face(dir);

    // --- jump ------------------------------------------------------------
    // A grounded jump wins. If there is no coyote time left, the subclass gets
    // a chance to spend the press on an air jump instead.
    if (this.buffer > 0) {
      if (this.coyote > 0) {
        this.body.setVelocityY(-this.jumpSpeed);
        this.buffer = 0;
        this.coyote = 0;
        this.jumpCutDone = false;
      } else if (this.tryAirJump()) {
        this.buffer = 0;
        this.jumpCutDone = false;
      }
    }

    // Release early => shorter hop. Only cut once per jump.
    if (!input.jumpHeld && !this.jumpCutDone && this.body.velocity.y < 0) {
      this.body.setVelocityY(this.body.velocity.y * TUNING.jumpCut);
      this.jumpCutDone = true;
    }

    // --- animation -------------------------------------------------------
    if (!freezeAnimation) {
      const vx = Math.abs(this.body.velocity.x);
      if (!onGround) {
        this.play(this.body.velocity.y < 0 ? PLAYER_ANIM.jump : PLAYER_ANIM.fall, true);
      } else if (vx > 18) {
        this.play(PLAYER_ANIM.run, true);
      } else {
        this.play(PLAYER_ANIM.idle, true);
      }
    }

    this.blink(time);
  }

  /** He blinks while nothing can hurt him, and only faintly once hazards can again. */
  protected blink(time: number): void {
    if (this.defiesHazards(time)) this.setAlpha(0.45 + 0.25 * Math.sin(time / 55));
    else this.setAlpha(this.isInvulnerable(time) ? 0.8 + 0.12 * Math.sin(time / 110) : 1);
  }

  /**
   * Extension hook for extra air jumps.
   *
   * The default does nothing. Override it in a `Player` subclass, apply your
   * own upward velocity, and return `true` when you have handled the press.
   * See docs/CHALLENGES.md, challenge 8.
   */
  protected tryAirJump(): boolean {
    return false;
  }

  springBounce(): void {
    this.body.setVelocityY(-TUNING.springVelocity);
    this.jumpCutDone = false;
  }

  /**
   * Take a hit, from an enemy or from a hazard (spikes, water, thorns). Returns false when still
   * invulnerable to it (nothing happened). Hazards count only the usual time after a hit, however
   * long he is safe from enemies: else he could run through any spikes.
   */
  hurt(fromX: number, time: number, hazard = false): boolean {
    if (this.dead || (hazard ? this.defiesHazards(time) : this.isInvulnerable(time))) return false;

    this.invulnUntil = time + this.invulnMs;
    this.hazardsUntil = time + TUNING.invulnMs;
    this.stunUntil =
      time + this.animDurationMs(this.spec.anims.hurt, this.spec.frameRates?.hurt ?? 1);
    const away = this.x < fromX ? -1 : 1;
    this.body.setVelocity(away * TUNING.knockbackX, -TUNING.knockbackY);
    this.play(PLAYER_ANIM.hurt, true);

    this.setTint(0xff8a8a);
    this.scene.time.delayedCall(150, () => this.clearTint());
    return true;
  }

  /** Death animation. The scene decides when to restart (see deathDurationMs). */
  kill(): void {
    if (this.dead) return;
    this.dead = true;
    this.setAlpha(1);

    if (this.spec.anims.death?.length) {
      // Collapse where the hero stands (gravity and the floor still apply),
      // then fade out once the animation has played.
      this.body.setVelocityX(0);
      this.play(PLAYER_ANIM.death, true);
      this.setTint(0xff8a8a);
      this.scene.time.delayedCall(150, () => this.clearTint());
      this.once(Phaser.Animations.Events.ANIMATION_COMPLETE_KEY + PLAYER_ANIM.death, () => {
        this.scene.tweens.add({ targets: this, alpha: 0, duration: 300, delay: 150 });
      });
      return;
    }

    // No death frames: the starter's pop-and-fade.
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, -260);
    this.body.setAllowGravity(true);
    this.play(PLAYER_ANIM.hurt, true);
    this.setTint(0xff6b6b);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      y: this.y - 48,
      duration: 550,
      delay: 120,
    });
  }
}
