import Phaser from 'phaser';
import { DASH, TUNING } from '@/config/physics';
import { comboAnimKey } from '@/core/animations';
import { Player } from '@/entities/Player';
import { playSfx } from '@/core/audio';
import { input } from '@/systems/InputManager';
import { ComboChain } from '@/systems/ComboChain';
import { run } from '@/systems/RunState';
import { approach } from '@/utils/math';
import type { ComboStep, PlayerSpec } from '@/content/player';
import type { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

/** Move speed and jump power are reduced to 75% while a combo window is open during a swing. */
const COMBO_WINDOW_SCALE = 0.75;

/**
 * The fire knight: the Player controller plus a timing-based attack chain, and the skills that
 * the villagers teach him (`run.skill`): a dash, faster attacks, longer invulnerability after a hit.
 *
 *   Space             quick attack → A window 0.2–0.5 s after Space
 *   Space → A         combo 1      → S window 0.5–0.9 s after A
 *   Space → A → S     combo 2      → D window 0.9–1.5 s after S
 *   Space → A → S → D combo 3      → chain ends
 *
 * Every attack plays its animation at its configured frame rate, times his attack
 * speed. Each step's hit lands once, on its impact frame. Combo windows are fixed
 * timelines measured from the key press that started the step, whether the
 * animation has finished or not; pressing the next key inside its window queues
 * that attack behind the currently playing animation, so queued attacks play in
 * order. Space (quick attack) is always available and begins a fresh chain: it
 * interrupts A, S and D, and during a quick attack it queues the next one (at
 * most one) instead of restarting. An invalid A/S/D press cancels further chaining
 * while the valid active/queued attacks still play out. Taking a hit breaks the
 * chain; the damage is applied by the scene through `hurt` (see `Hero.hurt` and
 * `GameScene.handleEnemy`). Timings, animation frames and hit areas are data in
 * PLAYER_SPEC.combo.
 *
 * While an attack animation plays the hero slides to a stop and cannot jump or
 * turn. While a combo window is open, movement is allowed at 75% move speed
 * and 75% jump power (the attack animation keeps playing while moving).
 * Outside a window, a new arrow or jump press cancels the attack and the chain
 * so the hero can move; a hit that has not landed yet is lost.
 *
 * The dash (Down, Shift or K) breaks the chain, too. It protects him from nothing,
 * and a hit ends it: he cannot get through an enemy or spikes.
 */
export class Hero extends Player {
  private readonly comboChain: ComboChain;
  private dashUntil = 0;
  /** When he can dash again. 0 once he can. */
  private dashReadyAt = 0;
  private nextGhostAt = 0;

  /** Who the latest attack of this combo hit. */
  private readonly lastHits = new Set<Enemy>();

  /** Last hit area, in world px (for debugging and tests). */
  lastHitbox?: Phaser.Geom.Rectangle;

  constructor(scene: Phaser.Scene, x: number, y: number, spec: PlayerSpec) {
    super(scene, x, y, spec);
    this.comboChain = new ComboChain(
      (spec.combo ?? []).map((step) => ({
        key: step.key,
        animationMs: ((step.swing.length + step.recover.length) / step.frameRate) * 1000,
        hitMs: (step.hitFrame / step.frameRate) * 1000,
        windowStartMs: step.windowStartMs,
        windowEndMs: step.windowEndMs,
      })),
    );
  }

  get dashing(): boolean {
    return this.scene.time.now < this.dashUntil;
  }

  /** True while an attack animation is still playing. */
  get attacking(): boolean {
    return this.comboChain.attacking;
  }

  /** Name of the attack animation being played (e.g. '2_atk'), or null. */
  get currentAttack(): string | null {
    if (!this.attacking) return null;
    return this.steps[this.comboChain.playingStep]?.name ?? null;
  }

  /**
   * The attack before `combo` (1, 2 and 3 for A, S and D) hit `enemy`, and `combo` is on its way:
   * queued behind it or swinging.
   */
  followsUpOn(enemy: Enemy, combo: number): boolean {
    return this.lastHits.has(enemy) && this.comboChain.isComing(combo);
  }

  private get steps(): ComboStep[] {
    return this.spec.combo ?? [];
  }

  protected override get moveSpeed(): number {
    return TUNING.maxRun * run.speedMultiplier * this.comboScale;
  }

  protected override get jumpSpeed(): number {
    return TUNING.jumpVelocity * this.comboScale;
  }

  /** A faster swing can end long before the window closes, and then nothing holds him back. */
  private get comboScale(): number {
    return this.attacking && this.comboChain.inWindow ? COMBO_WINDOW_SCALE : 1;
  }

  protected override get invulnMs(): number {
    return run.skill('invulnerability') ?? super.invulnMs;
  }

  override update(time: number, delta: number): void {
    if (this.dead) return;
    this.updateMoveCancel();
    this.updateCombo(time);

    if (this.updateDash(time)) return;

    if (!this.attacking) {
      const wasGrounded = this.body.blocked.down;
      super.update(time, delta);
      if (wasGrounded && this.body.velocity.y < -this.jumpSpeed * 0.8)
        playSfx(this.scene, 'sfx-jump', 0.4);
      return;
    }

    if (this.comboChain.inWindow) {
      // Combo window is open: allow movement/jump at 75% while the attack
      // animation keeps playing.
      const wasGrounded = this.body.blocked.down;
      super.update(time, delta, true);
      if (wasGrounded && this.body.velocity.y < -this.jumpSpeed * 0.8)
        playSfx(this.scene, 'sfx-jump', 0.4);
      return;
    }

    // Rooted while attacking: slide to a stop, swallow jump presses.
    const dt = Math.min(delta, 40) / 1000;
    input.consumeJump();
    const decel = this.body.blocked.down ? TUNING.runDecel : TUNING.airAccel;
    this.body.setVelocityX(approach(this.body.velocity.x, 0, decel * dt));
    this.blink(time);
  }

  /**
   * Taking a hit breaks any combo chain, and cancels the current attack or the dash. The
   * scene applies the HP damage right after this returns true.
   */
  override hurt(fromX: number, time: number, hazard = false): boolean {
    const hit = super.hurt(fromX, time, hazard);
    if (hit) this.stopActing();
    return hit;
  }

  override kill(): void {
    this.stopActing();
    super.kill();
  }

  private stopActing(): void {
    this.endCombo();
    this.dashUntil = 0;
    this.body.setAllowGravity(true);
  }

  /* ------------------------------------------------------------- dash */

  /** Returns true while the dash owns the hero this frame. */
  private updateDash(time: number): boolean {
    const direction = this.dashPressed();
    if (this.dashReadyAt && time >= this.dashReadyAt) {
      this.dashReadyAt = 0;
      this.glow();
    }
    const waitMs = run.skill('dash');
    if (direction && waitMs && !this.dashReadyAt && !this.isStunned(time)) {
      this.endCombo();
      this.dashUntil = time + DASH.durationMs;
      this.dashReadyAt = time + waitMs;
      this.face(direction);
      this.body.setAllowGravity(false);
      this.body.setMaxVelocity(DASH.speed, TUNING.maxFall); // it is lower in a combo window
      this.body.setVelocityY(0);
      this.play('player-run', true);
    }
    if (time < this.dashUntil) {
      this.body.setVelocityX(this.direction * DASH.speed);
      if (time >= this.nextGhostAt) {
        this.nextGhostAt = time + 35;
        const ghost = this.copy()
          .setDepth(this.depth - 1)
          .setTint(0xff9a5a)
          .setAlpha(0.5);
        this.scene.tweens.add({
          targets: ghost,
          alpha: 0,
          duration: 220,
          onComplete: () => ghost.destroy(),
        });
      }
      return true;
    }
    if (!this.body.allowGravity) {
      this.body.setAllowGravity(true);
      this.body.setVelocityX(this.body.velocity.x * 0.4);
    }
    return false;
  }

  /** The way he is told to dash, or 0: towards the arrow that is held, or else the way he faces. */
  private dashPressed(): number {
    if (!input.consumeDash()) return 0;
    return (input.right ? 1 : 0) - (input.left ? 1 : 0) || this.direction;
  }

  /** He lights up for a moment: he can dash again. */
  private glow(): void {
    const light = this.copy()
      .setDepth(this.depth + 1)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: light,
      alpha: 0,
      duration: 260,
      onUpdate: () =>
        light.setPosition(this.x, this.y).setFrame(this.frame.name).setFlipX(this.flipX),
      onComplete: () => light.destroy(),
    });
  }

  /** A picture of him as he is right now. */
  private copy(): Phaser.GameObjects.Image {
    return this.scene.add
      .image(this.x, this.y, this.texture.key, this.frame.name)
      .setFlipX(this.flipX);
  }

  /* ------------------------------------------------------------ combo */

  /** Runs before this frame's combo keys, so pressing an arrow and Space together attacks. */
  private updateMoveCancel(): void {
    if (this.attacking && this.comboChain.inWindow) {
      // Already moving at 75%. If the key is still held when the window closes,
      // the press is still queued and cancels then, so the hero is not stopped.
      if (!input.left && !input.right) input.consumeMovePress();
      return;
    }
    if (input.consumeMovePress() && this.attacking) this.comboChain.cancelToMove();
  }

  private updateCombo(time: number): void {
    const keys = input.consumeCombo();
    this.comboChain.rate = run.skill('attackSpeed') ?? 1;
    const update = this.comboChain.update(time);

    if (update.hitSteps.length > 0 && !this.isStunned(time)) {
      for (const stepIndex of update.hitSteps) {
        const step = this.steps[stepIndex];
        if (step) this.strike(step, stepIndex);
      }
    }
    for (const stepIndex of update.startedSteps) this.startStep(stepIndex);

    // Stunned (taking a hit) or dashing: drop presses and let any hit/end above stand.
    if (this.isStunned(time) || this.dashing) return;

    for (const key of keys) {
      const outcome = this.comboChain.press(key, time);
      // The latest press wins: an accepted attack overrides an earlier move press.
      if (outcome.result !== 'ignored' && outcome.result !== 'cancelled') input.consumeMovePress();
      if (outcome.startedStep !== null) this.startStep(outcome.startedStep);
    }
  }

  private startStep(index: number): void {
    const step = this.steps[index];
    if (!step) return;

    if (index === 0) this.lastHits.clear();
    // Play the full swing+recover clip in step with the chain.
    const frameRate = step.frameRate * this.comboChain.rate;
    this.play({ key: comboAnimKey(index, 'full'), frameRate });
    playSfx(this.scene, 'sfx-attack', 0.45);
  }

  private endCombo(): void {
    this.comboChain.cancel();
  }

  /* -------------------------------------------------------------- hit */

  /**
   * Hit every enemy overlapping the step's hit area, each at most once per
   * step. Damage = the step's damage (1, 2, 3, 4 along the combo) × the run's
   * damage ability (see GameScene.strikeEnemy). A hit stuns the enemy.
   */
  private strike(step: ComboStep, index: number): void {
    const { reach, back, height } = step.hitbox;
    const facing = this.flipX ? -1 : 1;
    const cx = this.body.center.x;
    const left = facing > 0 ? cx - back : cx - reach;
    const area = new Phaser.Geom.Rectangle(left, this.body.bottom - height, reach + back, height);
    this.lastHitbox = area;
    this.lastHits.clear();

    const game = this.scene as GameScene;
    const groups = game.groups;
    if (!groups) return;
    for (const child of groups.enemies.getChildren()) {
      const enemy = child as Enemy;
      if (!enemy.alive || !enemy.body) continue;
      const b = enemy.body;
      const box = new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height);
      if (!Phaser.Geom.Intersects.RectangleToRectangle(area, box)) continue;
      // HP, run damage ability, coin drops and bosses are handled by the scene.
      this.lastHits.add(enemy);
      game.strikeEnemy(enemy, step.damage, index);
    }
  }
}
