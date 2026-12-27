import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TUNING } from '@/config/physics';
import { TEX } from '@/core/textures';
import { run } from '@/systems/RunState';
import type { GameScene } from '@/scenes/GameScene';

/** Three shapes in three colours, in a sheet without a placeholder: no file, no leaves. */
const FRAMES = [0, 1, 2, 3, 4, 5, 6, 7, 8];
/** The hero whirls up a leaf after this many px at the speed he has without any upgrade. */
const STRIDE = 24;
/** How fast the wind blows the leaves, about, px/s. */
const WIND = 205;

const { FloatBetween } = Phaser.Math;

/**
 * Autumn leaves that make speed visible. The wind blows them against the way through the stage, so
 * they rush past a hero who runs, and once he runs at full speed they whirl up behind his feet,
 * more of them the faster his boots are.
 */
export class Leaves {
  private readonly wind: {
    emitter: Phaser.GameObjects.Particles.ParticleEmitter;
    every: number;
  }[] = [];
  private readonly whirl?: Phaser.GameObjects.Particles.ParticleEmitter;
  /** How far he ran since the last leaf, px. */
  private ran = 0;

  constructor(private scene: GameScene) {
    if (!scene.textures.exists(TEX.leaves)) return;
    this.blow({ depth: DEPTH.tiles - 2, every: 130, speed: [150, 260], scale: 1.5 });
    this.blow({ depth: DEPTH.effects, every: 420, speed: [260, 400], scale: 2 });
    this.whirl = scene.add
      .particles(0, 0, TEX.leaves, {
        frame: FRAMES,
        lifespan: { min: 380, max: 720 },
        speedX: { onEmit: () => this.back * FloatBetween(20, 110) },
        speedY: { min: -170, max: -50 },
        gravityY: 260,
        rotate: { start: 0, end: 400 },
        scale: 1.5,
        alpha: { start: 1, end: 0 },
        emitting: false,
      })
      .setDepth(DEPTH.player - 1);
  }

  /** The way behind the hero: 1 is right, -1 left. */
  private get back(): number {
    return -Math.sign(this.scene.player.body.velocity.x);
  }

  update(delta: number): void {
    const { body } = this.scene.player;
    // He passes the leaves sooner the faster he runs into the wind. More have to come, or the air
    // looks emptier the faster he gets.
    const passing = Math.max(0.5, Math.abs(body.velocity.x + WIND) / WIND);
    for (const { emitter, every } of this.wind) emitter.frequency = every / passing;

    const pace = Math.abs(body.velocity.x);
    if (!this.whirl || !body.blocked.down || pace < TUNING.maxRun * run.speedMultiplier * 0.9)
      return;
    this.ran += (pace * delta) / 1000;
    if (this.ran < STRIDE / run.speedMultiplier) return;
    this.ran = 0;
    this.whirl.emitParticleAt(body.center.x + this.back * 8, body.bottom - 3);
  }

  /** Leaves in the wind, all over what the camera shows. They fade in and out, so none pops up. */
  private blow({
    depth,
    every,
    speed: [slow, fast],
    scale,
  }: {
    depth: number;
    every: number;
    speed: [number, number];
    scale: number;
  }): void {
    const cam = this.scene.cameras.main;
    const emitter = this.scene.add
      .particles(0, 0, TEX.leaves, {
        frame: FRAMES,
        x: { onEmit: () => cam.scrollX + FloatBetween(0, GAME.WIDTH * 1.5) },
        y: { onEmit: () => cam.scrollY + FloatBetween(-40, GAME.HEIGHT) },
        speedX: { min: -fast, max: -slow },
        speedY: { min: 0, max: 70 },
        rotate: { start: 360, end: 0 },
        scale,
        lifespan: 3200,
        alpha: { onEmit: () => 0, onUpdate: (_leaf, _key, t) => Math.min(1, t * 6, (1 - t) * 6) },
        frequency: every,
        advance: 3200,
      })
      .setDepth(depth);
    this.wind.push({ emitter, every });
  }
}
