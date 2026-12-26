import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { bus } from '@/core/EventBus';
import { animKey, CREATURES, fitBody, type CreatureId } from '@/core/creatures';
import { STORY } from '@/content/story';
import { Enemy } from '@/entities/Enemy';
import { Bat } from '@/entities/enemies/Creatures';
import type { GameScene } from '@/scenes/GameScene';
import { findArena, type Arena } from '@/systems/Arena';

export type BossId = 'son1' | 'son2' | 'son3' | 'haradhon';
type Pattern = 'hop' | 'charge' | 'swoop' | 'curse';

interface BossDef {
  name: string;
  art: CreatureId;
  scale: number;
  hp: number;
  contact: number;
  pattern: Pattern;
  tint: number;
}

/** Each possessed son is a demon wearing a creature's shape; Haradhon is the curse itself. */
export const BOSSES: Record<BossId, BossDef> = {
  son1: { name: STORY.levels.water.boss, art: 'slime', scale: 3.2, hp: 14, contact: 1, pattern: 'hop', tint: 0x9ad0ff },
  son2: { name: STORY.levels.grove.boss, art: 'rat', scale: 3.4, hp: 20, contact: 2, pattern: 'charge', tint: 0xffd08a },
  son3: { name: STORY.levels.thicket.boss, art: 'bat', scale: 2.8, hp: 24, contact: 2, pattern: 'swoop', tint: 0xb6ff9a },
  haradhon: { name: STORY.levels.castle.boss, art: 'mimic', scale: 3.2, hp: 40, contact: 2, pattern: 'curse', tint: 0xff6a6a },
};

/** A hop's take-off speed and top sideways speed, px/s. */
const HOP = { up: 620, across: 260 };
/** Haradhon keeps at most this many summoned bats alive. */
const MAX_BATS = 2;

/**
 * A boss: sleeps until the hero enters its arena, then runs its pattern.
 * Walking bosses never leave the flat ground they start on (see systems/Arena).
 * Reports HP over the bus (`boss:hp`) and `boss:defeated` on death; the
 * GameScene frees the captive and opens the exit.
 */
export class Boss extends Enemy {
  readonly id: BossId;
  readonly def: BossDef;
  readonly maxHp: number;
  private awake = false;
  private nextMove = 0;
  private phase: 'idle' | 'telegraph' | 'act' | 'recover' = 'idle';
  private dir = -1;
  private homeY: number;
  private aura: Phaser.GameObjects.Ellipse;
  private nextSummon = 0;
  private useCharge = false;
  private readonly arena: Arena;
  /** True once the current hop has really left the ground. */
  private airborne = false;
  private bats: Bat[] = [];

  constructor(scene: GameScene, x: number, y: number, id: BossId) {
    const def = BOSSES[id];
    super(scene, x, y, CREATURES[def.art].key, 0);
    this.id = id;
    this.def = def;
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.contactDamage = def.contact;
    this.points = 1000;
    this.drop = 0;
    // Short stun: a hit makes the boss flinch, but a combo cannot lock it down.
    this.stunMs = 220;

    this.setScale(def.scale);
    fitBody(this, def.art);
    const art = CREATURES[def.art];
    this.y = y + 16 - def.scale * (art.body.y + art.body.h - art.frame / 2);
    this.homeY = this.y;
    this.setTint(def.tint);
    if (scene.anims.exists(animKey(def.art))) this.play(animKey(def.art));
    if (def.pattern === 'swoop') {
      this.body.setAllowGravity(false);
      this.homeY = y - 120;
      this.y = this.homeY;
    }

    this.arena = findArena(
      (px, py) => scene.level.isSolidAt(px, py),
      x,
      y,
      art.body.h * def.scale,
    );

    // Possession aura.
    this.aura = scene.add
      .ellipse(x, y, art.body.w * def.scale * 1.8, art.body.h * def.scale * 2.2, 0x7a0f2a, 0.35)
      .setDepth(DEPTH.enemies - 1);
    scene.tweens.add({ targets: this.aura, alpha: 0.12, duration: 600, yoyo: true, repeat: -1 });
    this.once('destroy', () => this.aura.destroy());

    scene.groups.enemies.add(this);
  }

  private get game(): GameScene {
    return this.scene as GameScene;
  }

  protected tick(time: number): void {
    const body = this.body;
    this.aura.setPosition(body.center.x, body.center.y);
    const player = this.game.player;
    const dx = player.x - body.center.x;

    if (!this.awake) {
      if (Math.abs(dx) < 520) this.wake(time);
      return;
    }

    if (this.def.pattern === 'curse' && this.hp <= this.maxHp / 2 && time > this.nextSummon) {
      this.nextSummon = time + 5200;
      this.summon();
    }

    switch (this.def.pattern) {
      case 'hop':
        return this.hop(time, dx);
      case 'charge':
        return this.charge(time, dx);
      case 'swoop':
        return this.swoop(time, dx, player.y - body.center.y);
      case 'curse':
        // Haradhon alternates his sons' attacks, faster when wounded.
        return this.useCharge ? this.charge(time, dx) : this.hop(time, dx);
    }
  }

  private wake(time: number): void {
    this.awake = true;
    this.nextMove = time + 900;
    const lines = STORY.bosses[this.id].intro;
    bus.emit('toast', { text: `${this.def.name}: “${lines.join(' ')}”` });
    bus.emit('boss:hp', { name: this.def.name, hp: this.hp, max: this.maxHp });
    this.scene.cameras.main.shake(260, 0.006);
  }

  private get rage(): number {
    return this.hp <= this.maxHp / 2 ? 0.65 : 1;
  }

  /** Is he at the end of his arena on the side he faces? (Walls stop him by themselves.) */
  private get atDrop(): boolean {
    const { left, right, leftEnd, rightEnd } = this.arena;
    return this.dir < 0
      ? leftEnd === 'drop' && this.body.left <= left
      : rightEnd === 'drop' && this.body.right >= right;
  }

  /** Sideways speed that lands a hop near the hero, inside the arena. */
  private hopSpeed(dx: number): number {
    const flight = (2 * HOP.up) / TUNING.gravity;
    const wanted = Phaser.Math.Clamp(dx * 1.1, -HOP.across, HOP.across) * flight;
    const { left, right } = this.arena;
    const room = this.body.width / 2;
    const x = this.body.center.x;
    return (Phaser.Math.Clamp(x + wanted, left + room, right - room) - x) / flight;
  }

  private hop(time: number, dx: number): void {
    // On a fast screen a frame can pass without a physics step, and the boss is
    // then still "on the ground" just after take-off. He lands only after flying.
    if (!this.body.blocked.down) this.airborne = true;
    if (this.body.blocked.down && (this.phase !== 'act' || this.airborne)) {
      if (this.phase === 'act') {
        this.phase = 'recover';
        this.setVelocityX(0);
        this.scene.cameras.main.shake(140, 0.006);
        this.nextMove = time + 700 * this.rage;
        if (this.def.pattern === 'curse') this.useCharge = true;
      } else {
        this.setVelocityX(0);
      }
      if (time > this.nextMove) {
        this.phase = 'act';
        this.airborne = false;
        this.setVelocity(this.hopSpeed(dx), -HOP.up);
      }
    }
    this.setFlipX(dx < 0);
  }

  private charge(time: number, dx: number): void {
    if (this.phase === 'idle' || this.phase === 'recover') {
      this.setVelocityX(0);
      this.setFlipX(dx < 0);
      if (time > this.nextMove) {
        this.phase = 'telegraph';
        this.dir = Math.sign(dx) || 1;
        this.nextMove = time + 550 * this.rage;
        this.setTint(0xffffff);
      }
    } else if (this.phase === 'telegraph') {
      if (time > this.nextMove) {
        this.phase = 'act';
        this.setTint(this.def.tint);
        this.nextMove = time + 1600;
      }
    } else {
      this.setVelocityX(this.dir * 360);
      this.setFlipX(this.dir < 0);
      const wall = this.body.blocked.left || this.body.blocked.right;
      if (wall || this.atDrop || time > this.nextMove) {
        this.phase = 'recover';
        this.setVelocityX(0);
        this.scene.cameras.main.shake(120, 0.005);
        this.nextMove = time + 900 * this.rage;
        if (this.def.pattern === 'curse') this.useCharge = false;
      }
    }
  }

  private swoop(time: number, dx: number, dy: number): void {
    if (this.phase === 'act') {
      if (time > this.nextMove) {
        this.phase = 'recover';
        this.nextMove = time + 1500 * this.rage;
      }
    } else {
      // Hover above the hero, then dive.
      const tx = this.game.player.x + Math.sin(time / 600) * 140;
      const ty = this.homeY + Math.sin(time / 300) * 20;
      this.setVelocity((tx - this.x) * 1.6, (ty - this.y) * 2.2);
      if (time > this.nextMove) {
        this.phase = 'act';
        this.nextMove = time + 900;
        this.scene.physics.velocityFromRotation(Math.atan2(dy, dx), 380, this.body.velocity);
      }
    }
    this.setFlipX(this.body.velocity.x < 0);
  }

  /** Refill to MAX_BATS. They carry no coins, or the fight would be a coin farm. */
  private summon(): void {
    this.bats = this.bats.filter((bat) => bat.alive);
    if (this.bats.length >= MAX_BATS) return;
    bus.emit('toast', { text: 'Haradhon: “Rise, my lost sons!”' });
    for (const offset of [-140, 140].slice(this.bats.length)) {
      const bat = new Bat(this.game, this.x + offset, this.y - 140);
      bat.drop = 0;
      this.bats.push(bat);
    }
  }

  override hit(damage: number, fromX: number): boolean {
    if (!this.awake) this.wake(this.scene.time.now);
    const killed = super.hit(damage, fromX);
    if (!killed) this.scene.time.delayedCall(90, () => this.active && this.setTint(this.def.tint));
    bus.emit('boss:hp', { name: this.def.name, hp: Math.max(0, this.hp), max: this.maxHp });
    return killed;
  }

  override kill(): void {
    if (!this.alive) return;
    super.kill();
    this.scene.cameras.main.shake(400, 0.01);
    bus.emit('boss:defeated', { id: this.id });
  }
}
