import { animKey, CREATURES, fitBody, type CreatureId } from '@/core/creatures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

const SLIME = { scale: 1.3, speed: 40 };

/**
 * The level roster, built on the Monsters Creatures Fantasy art:
 *   Slime  (Ghat)     slow, tanky, hops over gaps
 *   Rat    (Grove)    patrols, then charges when it sees you
 *   Bat    (Grove)    flies, swoops at you, hangs still for a moment, returns to its roost
 *   Passing bat (Grove, Thicket)  glows golden, swoops through you once and is gone
 *   Mimic  (Thicket, Keep)  a slime like the others until you get close, then chases
 */
abstract class Creature extends Enemy {
  protected dir = -1;
  /** Where the map put it, px. */
  protected readonly homeX: number;
  private nextHop = 0;

  constructor(scene: GameScene, x: number, y: number, id: CreatureId, scale: number) {
    super(scene, x, y, CREATURES[id].key, 0);
    this.homeX = x;
    this.setScale(scale);
    fitBody(this, id);
    // Feet on the floor of the spawn tile.
    const art = CREATURES[id];
    this.y = y + 16 - scale * (art.body.y + art.body.h - art.frame / 2);
    if (this.scene.anims.exists(animKey(id))) this.play(animKey(id));
    scene.groups.enemies.add(this);
  }

  protected get game(): GameScene {
    return this.scene as GameScene;
  }

  /** Distance to the player and which side they are on. */
  protected sense(): { dx: number; dy: number; dist: number } {
    const player = this.game.player;
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    return { dx, dy, dist: Math.hypot(dx, dy) };
  }

  protected patrol(speed: number): void {
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;
    if (this.game.level && this.body.blocked.down && !this.groundAhead()) this.dir *= -1;
    this.setVelocityX(this.dir * speed);
    this.setFlipX(this.dir < 0);
  }

  /** Does the ground go on in the direction it faces? A thin platform does not count. */
  protected groundAhead(): boolean {
    const aheadX = this.x + this.dir * (this.body.halfWidth + 4);
    return this.game.level.isSolidAt(aheadX, this.body.bottom + 4);
  }

  /** The way of a slime: slowly, with a hop now and then, and at most `strays` px from its home. */
  protected crawl(time: number, strays: number): void {
    const away = this.x - this.homeX;
    if (Math.abs(away) > strays) this.dir = -Math.sign(away);
    this.patrol(SLIME.speed);
    if (this.body.blocked.down && time > this.nextHop) {
      this.nextHop = time + 1800 + Math.random() * 900;
      this.setVelocityY(-360);
    }
  }
}

export class Slime extends Creature {
  /** `strays`: how far it goes from its place, px. Without it, as far as its ground goes. */
  constructor(
    scene: GameScene,
    x: number,
    y: number,
    private strays = Infinity,
  ) {
    super(scene, x, y, 'slime', SLIME.scale);
    this.hp = 3;
    this.points = 120;
    this.drop = 3;
  }

  protected tick(time: number): void {
    this.crawl(time, this.strays);
  }
}

export class Rat extends Creature {
  private chargeUntil = 0;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'rat', 1.1);
    this.hp = 1; // any hit kills
    this.points = 100;
  }

  protected tick(time: number): void {
    const { dx, dy } = this.sense();
    if (time > this.chargeUntil && Math.abs(dx) < 240 && Math.abs(dy) < 48) {
      this.dir = Math.sign(dx) || 1;
      this.chargeUntil = time + 900;
    }
    this.patrol(time < this.chargeUntil ? 240 : 70);
  }
}

/** A fast swoop, a pause that gives the hero time to hit back, then a slow flight home. */
const BAT = {
  sight: 280,
  swoopSpeed: 210,
  swoopMs: 1100,
  hangMs: 1500,
  /** Slower than the hero, or the flight home would be a second attack. */
  homeSpeed: 140,
  /** After the pause it cannot swoop again for this long, ms. */
  restMs: 1500,
};
/** After its only swoop a passing bat climbs away for this long, ms, then flies off as it fades. */
const PASSING = { climbMs: 500, fadeMs: 400 };

export class Bat extends Creature {
  private homeY: number;
  private swoopUntil = 0;
  private hangUntil = 0;
  private restUntil = 0;

  constructor(scene: GameScene, x: number, y: number, art: CreatureId = 'bat') {
    super(scene, x, y, art, 1);
    this.body.setAllowGravity(false);
    this.homeY = y;
    this.y = y;
    this.hp = 2;
    this.points = 110;
  }

  protected tick(time: number, _delta: number): void {
    const { dx, dy, dist } = this.sense();
    const { velocity } = this.body;
    if (time > this.restUntil && dist < BAT.sight) {
      this.swoopUntil = time + BAT.swoopMs;
      this.hangUntil = this.swoopUntil + BAT.hangMs;
      this.restUntil = this.hangUntil + BAT.restMs;
      this.scene.physics.velocityFromRotation(Math.atan2(dy, dx), BAT.swoopSpeed, velocity);
    } else if (time > this.hangUntil) {
      this.drift(time);
    } else if (time > this.swoopUntil) {
      velocity.set(0, 0);
    }
    this.faceAhead();
  }

  /** Drift home with a lazy figure-of-eight. */
  protected drift(time: number): void {
    const tx = this.homeX + Math.sin(time / 700) * 40;
    const ty = this.homeY + Math.sin(time / 350) * 12;
    this.body.velocity.set((tx - this.x) * 2.5, (ty - this.y) * 2.5).limit(BAT.homeSpeed);
  }

  protected faceAhead(): void {
    const { x } = this.body.velocity;
    if (x !== 0) this.setFlipX(x < 0);
  }

  protected override onHurt(fromX: number): void {
    // Cancel the swoop: the bat stays in the air where it was hit, also after the stun.
    this.swoopUntil = 0;
    super.onHurt(fromX);
  }
}

/**
 * A bat that swoops a single time, through where the hero stands and up again, and is gone.
 * A hit stops it for a moment, so the hero can finish it. That takes some skill, so it pays well,
 * and its golden glow says so.
 */
export class PassingBat extends Bat {
  override drop = 5;
  override gemChance = 0.2;
  /**
   * Ms until it reaches the hero, and until it flies off. Counted in frame deltas, like its
   * flight, or on a slow computer it would turn away before it gets there.
   */
  private reachIn = 0;
  private leaveIn = Infinity;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'goldenBat');
  }

  protected override tick(time: number, delta: number): void {
    const { velocity } = this.body;
    if (this.leaveIn === Infinity) {
      if (this.sense().dist < BAT.sight) this.swoop();
      else this.drift(time);
    } else {
      this.reachIn -= delta;
      this.leaveIn -= delta;
      if (this.reachIn <= 0) velocity.y = -Math.abs(velocity.y);
      if (this.leaveIn <= 0) this.leave();
    }
    this.faceAhead();
  }

  protected override onHurt(fromX: number): void {
    super.onHurt(fromX);
    this.reachIn = 0;
    this.leaveIn = BAT.hangMs - this.stunMs; // starts when the stun is over
  }

  private swoop(): void {
    const { velocity, center } = this.body;
    // Aims at the middle of his body, measured from his drawing: in the frame after a respawn
    // the body itself is not in its place yet.
    const { x, y, displayOriginY, body } = this.game.player;
    const middle = y - displayOriginY + body.offset.y + body.halfHeight;
    velocity.set(x - center.x, middle - center.y);
    this.reachIn = (velocity.length() / BAT.swoopSpeed) * 1000;
    this.leaveIn = this.reachIn + PASSING.climbMs;
    velocity.setLength(BAT.swoopSpeed);
  }

  /** It flies off and fades, without coins. */
  private leave(): void {
    this.alive = false; // nothing hits it any more, and it hurts nobody
    this.body.checkCollision.none = true;
    this.body.velocity.set(this.flipX ? -1 : 1, -1).setLength(BAT.swoopSpeed);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      duration: PASSING.fadeMs,
      onComplete: () => this.destroy(),
    });
  }
}

/** It takes its true shape when the hero is this close, px. Until then it stays by its place. */
const MIMIC = { sight: 170, strays: 48, chase: 115 };

/** One of the slimes, to all appearances, until the hero comes close. */
export class Mimic extends Creature {
  private revealed = false;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'slime', SLIME.scale);
    this.hp = 5;
    this.points = 200;
    this.drop = 5;
    this.contactDamage = 2;
  }

  protected tick(time: number): void {
    const { dx, dist } = this.sense();
    if (!this.revealed && dist < MIMIC.sight) this.reveal();
    if (!this.revealed) {
      this.crawl(time, MIMIC.strays);
      return;
    }
    if (Math.abs(dx) > 8) this.dir = Math.sign(dx);
    // At the end of its ground, or before a wall, it waits for him. To turn back would make it tremble.
    const { center, halfWidth, blocked } = this.body;
    const wall = this.game.level.isSolidAt(center.x + this.dir * (halfWidth + 12), center.y);
    if (blocked.down && (wall || !this.groundAhead())) {
      this.setVelocityX(0);
      this.setFlipX(this.dir < 0);
    } else this.patrol(MIMIC.chase);
  }

  /** The slime bursts, and the mimic leaps out of it, with its feet where the slime stood. */
  private reveal(): void {
    this.revealed = true;
    const feet = this.body.bottom;
    const { key, body, frame } = CREATURES.mimic;
    this.setTexture(key, 0).setScale(1.2);
    fitBody(this, 'mimic');
    this.y = feet - this.scaleY * (body.y + body.h - frame / 2);
    this.body.updateFromGameObject();
    if (this.scene.anims.exists(animKey('mimic'))) this.play(animKey('mimic'));
    this.setVelocityY(-260);
    this.game.burst(this.x, this.y, 0x4cc25a, 14); // the green of the slime
  }

  protected override onHurt(fromX: number): void {
    if (!this.revealed) this.reveal();
    super.onHurt(fromX);
  }
}
