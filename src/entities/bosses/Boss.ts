import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import {
  BOSS_SCALE,
  bossHp,
  bossLook,
  BOSSES,
  SHADOW,
  type AttackId,
  type BossAnim,
  type BossDef,
  type BossId,
  type BossLook,
  type BossRole,
} from '@/content/bosses';
import { playSfx } from '@/core/audio';
import { bossAnimKey } from '@/core/creatures';
import { bus } from '@/core/EventBus';
import { STORY } from '@/content/story';
import { Enemy } from '@/entities/Enemy';
import { Hero } from '@/entities/Hero';
import { GLOW_DEPTH, hurtHeroIn, Shockwave, WAVE } from '@/entities/bosses/attacks';
import { HitZone } from '@/entities/bosses/HitZone';
import type { GameScene } from '@/scenes/GameScene';
import { findArena, type Arena } from '@/systems/Arena';
import { BossBrain, swingMs, type BossSense, type BossStep, type Wave } from '@/systems/BossBrain';
import { bossLine } from '@/systems/BossLines';
import { run } from '@/systems/RunState';
import { SpeechBox, type SpeechOptions } from '@/ui/SpeechBox';
import { approach, clamp } from '@/utils/math';

/** He waits this far in front of the cage he guards, px. */
const GUARD_GAP = 100;
/** A hit stuns him for `stun` ms and pushes him `push` px away from the hero. */
const HIT = { stun: 250, push: 16 };
/**
 * S and D do more in a combo that broke his attack (BossBrain.cancel): S stuns him in place, and
 * D throws him back. By place in the combo.
 */
const BREAKING: Record<number, typeof HIT> = {
  2: { stun: 500, push: 0 },
  3: { stun: 500, push: 150 },
};
/** Space never pushes him farther than this, px, or A, which reaches 73 px, would miss after it. */
const QUICK_REACH = 70;
/** A leap lands `gap` px short of the hero, so the cut reaches him. */
const LEAP = { up: 700, across: 430, gap: 60 };
/** Springing away from the hero, px/s: a low hop backwards. */
const BACK = { up: 280, across: 520 };
const CHARGE_SPEED = 360;
const DIVE_SPEED = 470;
/** How far to the side of him a dive can reach, px. */
const DIVE_REACH = 320;
const FLOAT_SPEED = 420;
/** How fast he comes to a stop, px/s². */
const FRICTION = 1500;
/** A shadow that was called takes shape for this long, ms, before it can hurt or be hurt. */
const APPEAR_MS = 900;
/** How high over his head the mark of a warning ends, and what he says over that mark, px. */
const MARK_UP = 14;
const WORDS_UP = 54;
/** Colour of the possession aura: calm, about to attack, about to send ghosts, and wounded. */
export const AURA = { calm: 0x7a0f2a, warning: 0xff3b30, ghosts: 0xa040ff, wounded: 0xb0123c };

/** How far something slides within `ms` while it brakes from `speed`, px. */
function slide(speed: number, ms: number): number {
  const t = Math.min(ms / 1000, Math.abs(speed) / FRICTION);
  return Math.sign(speed) * (Math.abs(speed) * t - (FRICTION * t * t) / 2);
}

/**
 * A boss: stands idle by the cage until the hero comes near, then fights. What he
 * does, and when, comes from his moves (content/bosses.ts) through the BossBrain;
 * this class turns each step into movement, animation and hits, and shows where
 * they will land (HitZone). He never leaves the flat ground he starts on
 * (systems/Arena).
 *
 * His shadow on a return visit is the same boss with more health and a faster `pace`.
 * Everything here is planned in his own time (the brain's ms) and only sped up where it
 * meets physics: speeds times `pace`, accelerations times its square. So he covers the
 * same distances.
 *
 * Reports HP over the bus (`boss:hp`) and `boss:defeated` on death; the
 * GameScene frees the captive and opens the exit. A shadow called by Haradhon
 * (see `enter`) does not report its death: he watches it himself.
 */
export class Boss extends Enemy {
  readonly id: BossId;
  readonly def: BossDef;
  readonly maxHp: number;
  readonly displayName: string;
  /** Last hit area, in world px (for debugging and tests). */
  lastHitbox?: Phaser.Geom.Rectangle;

  protected readonly brain: BossBrain;
  protected readonly arena: Arena;
  protected readonly aura: Phaser.GameObjects.Ellipse;
  private readonly mark: Phaser.GameObjects.Image;
  private readonly look: BossLook;
  private readonly pace: number;
  private readonly zone: HitZone;
  private awake = false;
  /** The way he faces: 1 right, -1 left. */
  private dir = -1;
  /** Length of the latest warning, ms. */
  private warned = 0;
  /** Where the leap, dive or charge he is making will end, px, and how long it flies, ms. */
  private target = 0;
  private flightMs = 0;
  private takeOff = 0;
  /** The hero's present combo broke his attack. */
  private broken = false;
  private waves: Shockwave[] = [];
  /** What he says. */
  private words?: SpeechBox;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    id: BossId,
    readonly role: BossRole = 'boss',
  ) {
    const def = BOSSES[id];
    const look = bossLook(id, role !== 'boss');
    super(scene, x, y, look.key, 0);
    this.look = look;
    this.pace = role === 'shadow' ? SHADOW.pace : 1;
    this.displayName = role === 'boss' ? def.name : STORY.shadow.name(def.name);
    this.id = id;
    this.def = def;
    this.maxHp = bossHp(id, role, run.damage);
    this.hp = this.maxHp;
    this.contactDamage = 1;
    this.points = 1000;
    this.drop = 0;

    const { frame, feet, body, tall } = def.sheet;
    this.setScale(BOSS_SCALE);
    this.body.setSize(body.w, body.h, false);
    this.body.setOffset((frame.width - body.w) / 2, feet - body.h);
    // Bats bump into him without pushing him around.
    this.body.pushable = false;
    this.anims.timeScale = this.pace;

    const height = tall * BOSS_SCALE;
    this.arena = findArena((px, py) => scene.level.isSolidAt(px, py), x, y, height);
    this.x = this.post(x);
    this.y = this.standingY;
    this.setFlipX(true);
    this.play(this.anim('idle'));

    // Possession aura.
    this.aura = scene.add
      .ellipse(x, this.y, body.w * BOSS_SCALE * 1.9, height * 1.35, AURA.calm, 0.35)
      .setDepth(DEPTH.enemies - 1);
    scene.tweens.add({ targets: this.aura, alpha: 0.12, duration: 600, yoyo: true, repeat: -1 });
    this.zone = new HitZone(scene);
    this.mark = scene.add.image(x, y, 'warning').setOrigin(0.5, 1);
    this.mark.setDepth(GLOW_DEPTH).setVisible(false);
    this.once('destroy', () => {
      this.aura.destroy();
      this.mark.destroy();
      this.zone.destroy();
    });

    this.brain = new BossBrain(def.plan, def.attacks, { gait: this.gait, pace: this.pace });
    scene.groups.enemies.add(this);
    // Faster leaps of the same height. After joining the group, which resets it.
    this.body.setGravityY(TUNING.gravity * (this.pace ** 2 - 1));
  }

  /** Haradhon called this shadow: it takes shape and fights without waiting for the hero. */
  enter(): void {
    this.awake = true;
    this.untouchable = true;
    this.setAlpha(0);
    this.brain.interrupt([
      { do: 'appear', ms: APPEAR_MS },
      { do: this.gait, ms: 900 },
    ]);
    this.showHp();
  }

  protected get game(): GameScene {
    return this.scene as GameScene;
  }

  /** How he moves between attacks. */
  private get gait(): 'stalk' | 'float' {
    return this.def.hover ? 'float' : 'stalk';
  }

  protected anim(name: BossAnim, warn = false): string {
    return bossAnimKey(this.look, name, warn);
  }

  private get wounded(): boolean {
    return this.hp <= this.maxHp / 2;
  }

  /** Sideways distance to the hero; negative when he is to the left. */
  protected get heroDx(): number {
    return this.game.player.body.center.x - this.body.center.x;
  }

  protected tick(time: number, delta: number): void {
    if (this.awake) this.fight(time, Math.min(delta, 50));
    else if (Math.abs(this.heroDx) < this.def.wake) this.wake();
    // Last, because a step can put him somewhere else.
    const { center, bottom } = this.body;
    this.aura.setPosition(center.x, (bottom + this.headY) / 2);
    this.mark.setPosition(center.x, this.headY - MARK_UP + Math.sin(time / 60) * 3);
  }

  private fight(time: number, ms: number): void {
    this.zone.clear();
    if (this.game.player.dead) {
      this.mark.setVisible(false);
      this.stand(ms);
      return;
    }
    const wasStunned = this.brain.stunned;
    if (this.caught) this.brain.stun(ms + 1);
    for (const step of this.brain.update(ms, this.sense())) this.begin(step);
    this.untouchable = this.brain.untouchable;
    if (this.brain.stunned) {
      this.slow(ms);
    } else if (this.brain.step) {
      if (wasStunned) this.recover(this.brain.step);
      this.act(this.brain.step, ms, time);
    }
    this.stayInArena();
    if (this.zoneShown) this.showZone();
  }

  /** Where he waits: by the cage if his arena has one, else where the map puts him. */
  private post(x: number): number {
    const { level, levelDef } = this.game;
    const cage = levelDef.objects?.find(({ type }) => type === 'captive');
    if (!cage) return x;
    const cageX = level.tileToWorld(cage.x, cage.y).x;
    if (cageX < this.arena.left || cageX > this.arena.right) return x;
    return this.insideArena(cageX + Math.sign(x - cageX) * GUARD_GAP);
  }

  private wake(): void {
    this.awake = true;
    if (this.role === 'shadow') {
      run.faceShadow();
      bus.emit('toast', { text: STORY.shadow.wakes });
    } else {
      run.face(this.id);
      this.say(bossLine(this.id, run));
      bus.emit('boss:woke', { id: this.id });
    }
    this.showHp();
    this.scene.cameras.main.shake(260, 0.006);
  }

  /** Over his head, and over the mark of a warning there. `up`: how high over his head, px. */
  protected say(line: string, options: SpeechOptions = {}, up = WORDS_UP): void {
    const spot = () => {
      if (!this.active || !this.visible) return undefined;
      return { x: this.body.center.x, y: this.headY - up };
    };
    this.words?.close();
    this.words = new SpeechBox(this.scene, line, spot, options);
  }

  /** The top of his head, px. */
  private get headY(): number {
    return this.body.bottom - this.def.sheet.tall * BOSS_SCALE;
  }

  /** `waiting` while a shadow fights for him. */
  protected showHp(waiting = false): void {
    const hp = Math.max(0, this.hp);
    bus.emit('boss:hp', { name: this.displayName, hp, max: this.maxHp, waiting });
  }

  protected sense(): BossSense {
    const hero = this.game.player.body;
    const dx = this.heroDx;
    return {
      distance: Math.abs(dx),
      close: Math.abs(dx) < this.def.close,
      ahead: dx * this.dir,
      heroAbove: this.body.bottom - hero.bottom,
      grounded: this.body.blocked.down,
      end: this.arenaEnd(this.dir),
      wounded: this.wounded,
      canSummon: false,
      guarded: false,
      blind: [],
    };
  }

  /* ------------------------------------------------------------ steps */

  /** A step starts: strike a pose, take off, or land the hit. */
  protected begin(step: BossStep): void {
    const warning = step.do === 'warn';
    const ghosts = warning && step.ghosts;
    this.calmDown();
    if (warning) {
      this.mark.setVisible(true).setTexture(ghosts ? 'warning-ghosts' : 'warning');
      this.aura.setFillStyle(ghosts ? AURA.ghosts : AURA.warning, 0.55);
    }
    if (this.def.hover) {
      const aloft = step.do === 'float' || step.do === 'dive' || (warning && !this.onGround);
      this.body.setAllowGravity(!aloft);
    }

    switch (step.do) {
      case 'warn':
        this.warned = step.ms;
        this.face(this.heroDx);
        this.play(this.anim(step.pose, step.pose in this.def.attacks));
        break;
      case 'back':
        this.face(this.heroDx);
        this.setVelocity(-this.dir * BACK.across * this.pace, -BACK.up * this.pace);
        this.play(this.anim(step.pose, step.pose in this.def.attacks));
        break;
      case 'leap':
        this.leap();
        break;
      case 'dive':
        this.dive();
        break;
      case 'charge':
        this.target = this.chargeEnd(step.ms);
        this.playRow('run');
        break;
      case 'swing': {
        const { lunge = 0 } = this.def.attacks[step.attack]!;
        this.setVelocityX(this.dir * lunge * this.pace); // a leap ends dead on its mark
        this.play(this.anim(step.attack));
        playSfx(this.scene, 'sfx-attack', 0.5);
        break;
      }
      case 'strike':
        this.strike(step.attack, step.wave);
        break;
      case 'appear':
        this.face(this.heroDx);
        this.fade(1, step.ms);
        break;
      case 'reel':
        this.playRow('hurt');
        this.scene.cameras.main.shake(320, 0.008);
        break;
      case 'stunned':
        this.setVelocityX(-this.dir * 160); // bounces off the wall
        this.playRow('hurt');
        this.scene.cameras.main.shake(200, 0.009);
        break;
    }
  }

  /** No warning: hide the mark, and let the aura show only whether he is wounded. */
  private calmDown(): void {
    this.mark.setVisible(false);
    this.aura.setFillStyle(this.wounded ? AURA.wounded : AURA.calm, this.wounded ? 0.55 : 0.35);
  }

  /** What a step does on every frame. */
  protected act(step: BossStep, ms: number, time: number): void {
    switch (step.do) {
      case 'stalk':
        this.walk(ms);
        break;
      case 'float':
        this.float(time);
        break;
      case 'warn':
        if (this.body.allowGravity) this.slow(ms);
        else this.setVelocity(0, 0);
        break;
      case 'leap':
        this.setVelocityX(((this.target - this.takeOff) / this.flightMs) * 1000 * this.pace);
        if (this.body.velocity.y > 0) this.play(this.anim(step.attack, true), true);
        break;
      case 'charge':
        this.setVelocityX(this.dir * CHARGE_SPEED * this.pace);
        break;
      case 'back':
      case 'dive':
        break;
      case 'rest':
      case 'appear':
        this.stand(ms);
        break;
      default:
        this.slow(ms);
    }
  }

  /** A stun is over: back to what he was doing. The other steps strike their own pose. */
  private recover(step: BossStep): void {
    if (step.do === 'strike') this.playRow('idle');
    if (step.do !== 'warn') return;
    // Straight to the raised weapon: he does not wind up twice.
    const windup = this.def.attacks[step.pose as AttackId]?.windup;
    const key = this.anim(step.pose, windup !== undefined);
    this.play({ key, startFrame: windup ? windup - 1 : 0 });
  }

  private get onGround(): boolean {
    return this.body.blocked.down;
  }

  protected face(dx: number): void {
    this.dir = dx < 0 ? -1 : 1;
    this.setFlipX(this.dir < 0);
  }

  protected playRow(anim: 'idle' | 'run' | 'jump' | 'fall' | 'hurt'): void {
    this.play(this.anim(anim), true);
  }

  protected fade(alpha: number, ms: number): void {
    this.scene.tweens.killTweensOf(this);
    if (ms > 0) this.scene.tweens.add({ targets: this, alpha, duration: ms });
    else this.setAlpha(alpha);
  }

  private get friction(): number {
    return FRICTION * this.pace ** 2;
  }

  private slow(ms: number): void {
    this.setVelocityX(approach(this.body.velocity.x, 0, (this.friction * ms) / 1000));
    if (!this.body.allowGravity) this.setVelocityY(0); // a flyer hangs in the air
  }

  private stand(ms: number): void {
    this.slow(ms);
    this.playRow('idle');
  }

  /** Come closer, but not into the hero. */
  private walk(ms: number): void {
    this.face(this.heroDx);
    const blocked = this.arenaEnd(this.dir) !== null;
    if (blocked || Math.abs(this.heroDx) < this.def.close) {
      this.stand(ms);
      return;
    }
    this.setVelocityX(this.dir * this.def.walk * this.pace);
    this.playRow('run');
  }

  /** Hang in the air near the hero, out of reach of most attacks. */
  private float(time: number): void {
    this.face(this.heroDx);
    const x = this.insideArena(this.game.player.body.center.x + Math.sin(time / 600) * 120);
    this.flyTo(x, (this.def.hover ?? 0) - Math.sin(time / 300) * 10);
    this.playRow('fall');
  }

  /** Fly towards `x`, with his feet `up` px above the ground, slower as he gets there. */
  protected flyTo(x: number, up: number): void {
    const { center, bottom } = this.body;
    this.body.velocity
      .set((x - center.x) * 1.8, (this.arena.floor - up - bottom) * 3)
      .limit(FLOAT_SPEED);
  }

  /** Where a leap from here would bring him down: in front of the hero, if he can jump that far. */
  private leapEnd(): number {
    const x = this.body.center.x;
    const range = (LEAP.across * this.leapMs) / 1000;
    const target = this.insideArena(x + this.heroDx - this.dir * LEAP.gap);
    return clamp(target, x - range, x + range);
  }

  private get leapMs(): number {
    return ((2 * LEAP.up) / TUNING.gravity) * 1000;
  }

  private leap(): void {
    this.takeOff = this.body.center.x;
    this.target = this.leapEnd();
    this.flightMs = this.leapMs;
    this.setVelocityY(-LEAP.up * this.pace);
    this.playRow('jump');
  }

  /** Where a dive from here would bring him down: on the hero, if he can reach that far. */
  private diveEnd(): number {
    const x = this.body.center.x;
    return x + clamp(this.insideArena(x + this.heroDx) - x, -DIVE_REACH, DIVE_REACH);
  }

  /** How long a dive to `x` takes, ms. */
  private diveMs(x: number): number {
    const { center, bottom } = this.body;
    return (Math.hypot(x - center.x, this.arena.floor - bottom) / DIVE_SPEED) * 1000;
  }

  private dive(): void {
    this.target = this.diveEnd();
    this.flightMs = this.diveMs(this.target);
    const { center, bottom } = this.body;
    const down = this.arena.floor - bottom;
    this.body.velocity.set(this.target - center.x, down).setLength(DIVE_SPEED * this.pace);
    this.playRow('run');
  }

  /** The farthest a charge from here can go. */
  private chargeEnd(ms: number): number {
    return this.insideArena(this.body.center.x + (this.dir * CHARGE_SPEED * ms) / 1000);
  }

  /** What `attack` hits if he stands at `x`, in world px. */
  private hitArea(attack: AttackId, x: number): Phaser.Geom.Rectangle {
    const { reach, back, height } = this.def.attacks[attack]!.hitbox;
    return new Phaser.Geom.Rectangle(
      x - (this.dir > 0 ? back : reach) * BOSS_SCALE,
      this.arena.floor - height * BOSS_SCALE,
      (reach + back) * BOSS_SCALE,
      height * BOSS_SCALE,
    );
  }

  /** The weapon connects: hurt the hero in front of him, once. */
  private strike(attack: AttackId, wave?: Wave): void {
    const { x } = this.body.center;
    const area = this.hitArea(attack, x);
    this.lastHitbox = area;
    hurtHeroIn(this.game, area, this.x, this.def.damage);

    if (!wave) return;
    this.scene.cameras.main.shake(160, 0.007);
    this.waves = this.waves.filter((w) => w.active);
    for (const dir of this.waveDirs(wave)) {
      this.waves.push(new Shockwave(this.game, x + dir * WAVE.start, this.arena, dir));
    }
  }

  private waveDirs(wave: Wave): number[] {
    return wave === 'both' ? [this.dir, -this.dir] : [this.dir];
  }

  /** The hero sees where his attacks will land. */
  protected get zoneShown(): boolean {
    return true;
  }

  /** A, S and D cancel only what the red area warns of: swings, never from the dark. */
  private get canCancel(): boolean {
    return this.zoneShown && this.brain.swinging;
  }

  /**
   * The hero's next blow is on its way, and he reels until it lands. A lands 0.7 s after Space, and
   * D 1.0 s after S: without this his swing would nearly always come before A, and D would always
   * miss him.
   */
  private get caught(): boolean {
    const { player } = this.game;
    if (!(player instanceof Hero)) return false;
    return (
      (this.canCancel && player.followsUpOn(this, 1)) ||
      (this.broken && player.followsUpOn(this, 3))
    );
  }

  /** Shows where the attack he warns of, or is making, will land. */
  private showZone(): void {
    const { step, ahead, time } = this.brain;
    const warning = step?.do === 'warn';
    const attack = warning ? ahead[0] : step;
    if (!attack) return;
    const { center, velocity, halfWidth, height, width } = this.body;
    const { floor } = this.arena;
    const wait = warning ? step.ms - time : 0; // until the attack starts
    const speed = velocity.x / this.pace;
    const x = center.x + slide(speed, wait); // where it starts
    /** From 0, when the warning began, to 1, when the attack has come down. */
    const progress = (flight = 0) =>
      Math.min(1, (warning ? time : this.warned + time) / (this.warned + flight));

    switch (attack.do) {
      case 'swing': {
        const { lunge = 0 } = this.def.attacks[attack.attack]!;
        const ms = swingMs(this.def.attacks[attack.attack]);
        const stride = warning ? slide(this.dir * lunge, ms) : slide(speed, ms - time);
        this.zone.area(this.hitArea(attack.attack, x + stride), progress());
        this.showWaves(x + stride, attack.wave);
        break;
      }
      case 'leap': {
        const end = warning ? this.leapEnd() : this.target;
        this.zone.area(this.hitArea(attack.attack, end), progress(this.leapMs));
        const cut = ahead[warning ? 1 : 0];
        if (cut?.do === 'swing') this.showWaves(end, cut.wave);
        break;
      }
      case 'dive': {
        const end = warning ? this.diveEnd() : this.target;
        const flight = warning ? this.diveMs(end) : this.flightMs;
        this.zone.path(center.x, center.y, end, floor - height / 2, width);
        const area = new Phaser.Geom.Rectangle(end - halfWidth, floor - height, width, height);
        this.zone.area(area, progress(flight));
        break;
      }
      case 'charge':
        this.zone.lane(
          x,
          warning ? this.chargeEnd(attack.ms) : this.target,
          floor,
          height,
          'blade',
        );
        break;
    }
  }

  private showWaves(x: number, wave?: Wave): void {
    if (!wave) return;
    const { left, right, floor } = this.arena;
    for (const dir of this.waveDirs(wave)) {
      const from = x + dir * WAVE.start;
      this.zone.lane(
        from,
        clamp(from + dir * WAVE.range, left, right),
        floor,
        WAVE.height,
        'ghosts',
      );
    }
  }

  /* ------------------------------------------------------------ arena */

  /** What ends the arena on side `dir`, if he is touching it. */
  private arenaEnd(dir: number): Arena['leftEnd'] | null {
    const { left, right, leftEnd, rightEnd } = this.arena;
    if (dir < 0) return this.body.left <= left + 2 ? leftEnd : null;
    return this.body.right >= right - 2 ? rightEnd : null;
  }

  protected insideArena(x: number): number {
    const room = this.body.halfWidth;
    return clamp(x, this.arena.left + room, this.arena.right - room);
  }

  /** Put him on the ground at `x`, standing still. */
  protected standAt(x: number): void {
    this.body.reset(x, this.standingY);
    // Until the next physics step, reset() ignores where the body sits in the drawing.
    this.body.updateFromGameObject();
  }

  /** Where the middle of his drawing is when he stands on the ground. */
  private get standingY(): number {
    const { feet, frame } = this.def.sheet;
    return this.arena.floor - (feet - frame.height / 2) * BOSS_SCALE;
  }

  /** Walls stop him by themselves; stop him at a drop too. */
  private stayInArena(): void {
    const vx = this.body.velocity.x;
    if (vx !== 0 && this.arenaEnd(vx) === 'drop') this.setVelocityX(0);
  }

  /* ------------------------------------------------------------- hits */

  override hit(damage: number, fromX: number, combo = 0): boolean {
    if (this.untouchable) return false;
    if (!this.awake) this.wake();
    const wasWounded = this.wounded;
    const killed = super.hit(damage, fromX, combo);
    if (!killed && !wasWounded && this.wounded) this.scene.cameras.main.shake(320, 0.008);
    this.showHp();
    return killed;
  }

  /**
   * Stunned and pushed back, unless he is already leaping, diving or charging. A, S or D breaks
   * an attack he shows a red area for; in his openings they are hits like any other.
   */
  protected override onHurt(fromX: number, combo = 0): void {
    if (combo <= 1) this.broken = false; // a new combo
    if (combo > 0 && this.canCancel) {
      this.brain.cancel();
      this.calmDown();
      this.broken = true;
    }
    const blow = (this.broken && BREAKING[combo]) || HIT;
    if (!this.brain.stun(blow.stun)) return;
    const gap = Math.abs(this.heroDx) - this.body.halfWidth;
    const push = combo === 0 ? clamp(QUICK_REACH - gap, 0, blow.push) : blow.push;
    const speed = Math.sqrt(2 * this.friction * push); // he brakes to a stop after `push` px
    this.setVelocityX(this.x < fromX ? -speed : speed);
    this.playRow('hurt');
  }

  /** Defeated: he falls where he is, and the curse leaves with its spirits. */
  override kill(): void {
    if (!this.alive) return;
    this.alive = false;
    this.words?.close();
    this.mark.setVisible(false);
    this.aura.setVisible(false);
    this.zone.setVisible(false);
    for (const wave of this.waves) wave.destroy();
    this.body.setAllowGravity(true);
    this.setVelocity(0, 0);
    this.clearTint();
    this.anims.timeScale = 1;
    this.play(this.anim('death'));
    const { frames, fps } = this.def.anims.death;
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      delay: (frames / fps) * 1000 + 700,
      duration: 600,
      onComplete: () => this.destroy(),
    });
    this.scene.cameras.main.shake(400, 0.01);
    if (this.role === 'summoned') return;
    bus.emit('boss:defeated', { id: this.id, shadow: this.role === 'shadow' });
  }
}
