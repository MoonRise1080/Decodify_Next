import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { HUB } from '@/config/hub';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { bindMuteToggle, playMusic, playSfx } from '@/core/audio';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import type { Enemy } from '@/entities/Enemy';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Portal } from '@/entities/Portal';
import type { Player } from '@/entities/Player';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { TuningPanel } from '@/ui/TuningPanel';
import { STORY } from '@/content/story';
import { LEVEL_REWARD, type LevelId } from '@/config/run';
import { Coin } from '@/entities/Coin';
import type { Captive } from '@/entities/Captive';
import { Gem } from '@/entities/Gem';
import { Approach } from '@/systems/Approach';
import { Darkness } from '@/systems/Darkness';
import { HubPeople } from '@/systems/HubPeople';
import { HubShops } from '@/systems/HubShops';
import { Leaves } from '@/systems/Leaves';
import { revisitLevel } from '@/systems/Revisit';
import { run } from '@/systems/RunState';

/** Base run speed before the speed ability, captured once (after tuning overrides load). */
let baseMaxRun: number | undefined;

const ABILITY_TEXT = { speed: 'SPEED', damage: 'DAMAGE', health: 'VITALITY' } as const;
import type { LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
  portals: Phaser.Physics.Arcade.StaticGroup;
}

interface GameSceneData {
  levelId?: string;
  /** Toast shown on arrival (death / victory messages in the Hub). */
  message?: string;
  /** Where the hero appears, px. Without it, at the `playerStart` of the level. */
  spawnX?: number;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, attack, hurt, spring, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;
  /** Caged villagers in this level (filled by the `captive` factory). */
  captives: Captive[] = [];

  private finished = false;
  private dying = false;
  private tuning?: TuningPanel;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();
  private darkness?: Darkness;
  private leaves?: Leaves;
  private approach?: Approach;
  private hubShops?: HubShops;
  private hubPeople?: HubPeople;
  private safe = { x: 0, y: 0 };
  private nextSafeAt = 0;
  private bossDefeated = false;
  private hasBoss = false;

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const base = getLevel(levelId);
    if (!base) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    // A level cleared this run comes back with the boss's shadow and without the captive.
    const def = run.cleared.has(base.id as LevelId) ? revisitLevel(base) : base;
    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.platformPrev.clear();
    this.captives = [];
    this.bossDefeated = false;
    run.foe = null; // nobody's fight carries over from another level
    this.hasBoss = (def.objects ?? []).some((o) => o.type.startsWith('boss.'));
    // The village is safe: rest to full HP.
    if (def.id === 'hub') run.heal(run.maxHp);
    gameState.startLevel(def.id);
    const betLost = run.enterLevel(def.id);

    // Speed ability scales the run speed.
    baseMaxRun ??= TUNING.maxRun;
    TUNING.maxRun = baseMaxRun * run.speedMultiplier;
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(
      this,
      theme,
      (def.map[0]?.length ?? 0) * GAME.TILE_SIZE,
      def.map.length * GAME.TILE_SIZE,
    );

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
      portals: this.physics.add.staticGroup(),
    };

    this.level = new LevelManager(this, def);
    this.level.build();

    const spawn = this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    spawn.x = data.spawnX ?? spawn.x;
    this.player = createPlayer(this, spawn.x, spawn.y);
    this.safe = { x: spawn.x, y: spawn.y };

    // Modular systems: hub shops and people, darkness. (Hero attacks live in Hero.ts.)
    this.hubShops = def.id === 'hub' ? new HubShops(this) : undefined;
    this.hubPeople = def.id === 'hub' ? new HubPeople(this) : undefined;
    this.darkness = theme.dark && def.theme === 'thicket' ? new Darkness(this) : undefined;

    const offBoss = bus.on('boss:defeated', ({ id, shadow }) => this.onBossDefeated(id, shadow));
    this.events.once('shutdown', offBoss);
    // The last fight has its own music.
    const offWoke = bus.on('boss:woke', ({ id }) => {
      if (id === 'haradhon') playMusic(this, 'bgm-final-boss');
    });
    this.events.once('shutdown', offWoke);
    const news = [betLost && STORY.people.gambler.keeps(betLost), data.message].filter(Boolean);
    if (news.length) {
      this.time.delayedCall(900, () => bus.emit('toast', { text: news.join(' ') }));
    }

    this.setupCamera();
    this.setupCollisions();
    this.leaves = theme.leaves ? new Leaves(this) : undefined;
    this.approach = def.lastDrop ? new Approach(this, def.lastDrop) : undefined;

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id, hint: def.hint });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    this.bindKeys();
    bindMuteToggle(this);

    if (def.id === 'hub') {
      playMusic(this, 'bgm-hub');
    } else {
      playMusic(this, 'bgm-boss');
    }

    this.events.once('shutdown', () => {
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) {
      return;
    }

    this.player.update(time, delta);
    this.carryRiders();
    this.darkness?.update();
    this.leaves?.update(delta);
    this.approach?.update();
    if (!this.hubShops?.update() && !this.hubPeople?.update()) this.updatePortals();
    this.updateCaptives();
    this.trackSafeGround(time);

    if (this.player.y > this.level.heightPx + 40) this.hurtAndRespawn(1);
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, this.groups.platforms);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    // The fallen and the untouchable do not stand in the others' way.
    const solid = (object: unknown) => {
      const { alive, untouchable } = object as Enemy;
      return alive && !untouchable;
    };
    this.physics.add.collider(
      this.groups.enemies,
      this.groups.enemies,
      undefined,
      (a, b) => solid(a) && solid(b),
    );

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.hurtAndRespawn(1);
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        if (this.hasBoss && !this.bossDefeated) return;
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (this.finished || this.dying) return;
      run.abandonLevel();
      this.scene.restart({ levelId: this.levelDef.id });
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    playSfx(this, 'sfx-coin');
    if (coin instanceof Gem) {
      run.gems += 1;
      bus.emit('toast', { text: 'A gem! Spend it in a shop for a double boost.' });
      this.burst(coin.x, coin.y, 0x7ef2ff, 10);
    } else {
      run.coins += 1;
      gameState.addScore(10);
      this.burst(coin.x, coin.y, 0xffd166, 6);
    }
    bus.emit('run:changed', {});
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive || enemy.untouchable) return;

    const player = this.player;
    if (run.invincible) return; // judge mode: enemies pass through harmlessly
    if (!player.hurt(enemy.x, this.time.now)) return;
    this.burst(player.x, player.y, 0xff6b6b, 5);
    this.damagePlayer(enemy.contactDamage);
  }

  /**
   * The one place an enemy takes a hit from the hero's attacks.
   * Damage = `power` (the combo step's damage) × the run's damage ability.
   */
  strikeEnemy(enemy: Enemy, power: number, combo = 0): void {
    if (!enemy.alive || enemy.untouchable) return;
    const killed = enemy.hit(run.damage * power, this.player.x, combo);
    this.burst(enemy.x, enemy.y, killed ? 0x9a6cff : 0xffffff, killed ? 10 : 4);
    this.cameras.main.shake(60, 0.003);
    if (!killed) return;
    gameState.addScore(enemy.points);
    if (Math.random() < enemy.gemChance) {
      new Gem(this, enemy.x, enemy.y - 10);
      return;
    }
    for (let i = 0; i < enemy.drop; i++) {
      new Coin(this, enemy.x + (i - (enemy.drop - 1) / 2) * 18, enemy.y - 10);
    }
  }

  /** Lose HP; at 0 the run ends. */
  damagePlayer(amount: number): void {
    const dead = run.takeDamage(amount);
    bus.emit('run:changed', {});
    if (dead) this.runDeath();
  }

  /** Spikes, water, thorns and pits: lose HP and return to the last safe ground. */
  private hurtAndRespawn(amount: number): void {
    if (this.dying || this.finished) return;
    if (!this.player.hurt(this.player.x, this.time.now) && this.player.y < this.level.heightPx)
      return;
    this.cameras.main.shake(120, 0.006);
    this.damagePlayer(amount);
    if (this.dying) return;
    this.player.body.reset(this.safe.x, this.safe.y);
    this.cameras.main.flash(120, 255, 80, 80);
  }

  private trackSafeGround(time: number): void {
    const body = this.player.body;
    if (time < this.nextSafeAt || !body.blocked.down) return;
    // While he blinks he may be standing in spikes. From there he would run on, spike by spike.
    if (this.player.isInvulnerable(time)) return;
    this.nextSafeAt = time + 250;
    const level = this.level;
    const foot = body.bottom + 4;
    if (level.isSolidAt(body.left - 6, foot) && level.isSolidAt(body.right + 6, foot)) {
      this.safe = { x: this.player.x, y: this.player.y - 4 };
    }
  }

  private onBossDefeated(id: string, shadow: boolean): void {
    this.bossDefeated = true;
    run.foe = null;
    bus.emit('boss:hp', { name: '', hp: 0, max: 0 });
    gameState.addScore(1000);
    if (id === 'haradhon') {
      bus.emit('toast', { text: STORY.bosses.haradhon.freed });
      run.clearLevel('keep');
      this.finished = true;
      this.time.delayedCall(2600, () => {
        this.cameras.main.fadeOut(900);
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
          this.scene.stop(SCENES.HUD);
          this.scene.start(SCENES.ENDING);
        });
      });
      return;
    }
    this.dropGem();
    if (shadow) {
      const owed = run.beatShadow(this.levelDef.id as LevelId);
      const gambler = owed ? ` ${STORY.people.gambler.owes(owed)}` : '';
      bus.emit('run:changed', {});
      bus.emit('toast', { text: STORY.shadow.beaten + gambler });
      return;
    }
    // He falls first, then the cage opens. Otherwise a hero who wins right beside it would
    // rescue the villager at once and leave without the gem.
    this.time.delayedCall(1500, () => {
      const freed = STORY.bosses[id as 'son1' | 'son2' | 'son3']?.freed ?? '';
      bus.emit('toast', { text: `${freed} The cage is open!` });
      this.captives.forEach((captive) => captive.free());
    });
  }

  /**
   * A boss leaves a gem beside the hero: at the height of the ground he last stood on, as he may
   * be in mid-air, and on the side without a wall or a drop. The steps are smaller than a tile, so
   * a thin wall is not skipped.
   */
  private dropGem(): void {
    const { x } = this.player;
    const y = Math.max(this.player.y, this.safe.y) - 40;
    const walled = [20, 45, 70].some((dx) => this.level.isSolidAt(x + dx, y));
    const floor = y + 40 + (this.player.body.bottom - this.player.y) + 8;
    const drop = !this.level.isSolidAt(x + 70, floor);
    new Gem(this, x + (walled || drop ? -60 : 60), y);
  }

  private updateCaptives(): void {
    for (const captive of this.captives) {
      if (!captive.freed || captive.rescued) continue;
      if (!this.physics.overlap(this.player, captive.trigger)) continue;
      const lines = captive.rescue();
      if (lines) bus.emit('toast', { text: `${captive.villagerName}: “${lines.join(' ')}”` });
      this.time.delayedCall(1800, () => this.completeLevel());
    }
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /** Show the prompt of the portal the player stands in; F travels through it. */
  private updatePortals(): void {
    // Always consume, so an F pressed elsewhere does not fire on arrival.
    const pressed = input.consumeInteract();
    let near: Portal | undefined;
    for (const child of this.groups.portals.getChildren()) {
      const portal = child as Portal;
      const inside = this.physics.overlap(this.player, portal);
      portal.setHighlighted(inside);
      if (inside) near = portal;
    }
    if (!near || !pressed) return;

    const { level, name, locked } = near.options;
    if (locked || !getLevel(level)) {
      bus.emit('toast', { text: `${name} is sealed. Its mirror is shattered.` });
      this.cameras.main.shake(90, 0.003);
      return;
    }

    this.finished = true;
    playSfx(this, 'sfx-teleport');
    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;
    this.cameras.main.flash(160, 140, 230, 255);
    this.cameras.main.fadeOut(320, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      // The run carries on: coins, gems and abilities persist between levels.
      this.scene.start(SCENES.GAME, { levelId: level });
    });
  }

  /* ------------------------------------------------------------- state */

  /** Death: play the hero's death, then he wakes by the Hub's portals, with his powers but few coins. */
  private runDeath(): void {
    if (this.dying || this.finished) return;
    this.dying = true;
    this.player.kill();
    const { kept, lost } = run.die();
    bus.emit('run:changed', {});
    this.cameras.main.shake(220, 0.01);
    const wait = Math.max(1200, this.player.deathDurationMs + 450);
    this.time.delayedCall(wait, () => {
      this.cameras.main.fadeOut(500, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.start(SCENES.GAME, {
          levelId: 'hub',
          spawnX: HUB.wakeX,
          message: `${STORY.death} Kept ${kept} coins, lost ${lost}. Your powers, shops and portals remain.`,
        });
      });
    });
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    save.recordBest(this.levelDef.id, {
      coins: run.coins,
      score: gameState.score,
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    // Captive rescued: power granted, shop opens, next portal opens.
    const id = this.levelDef.id as LevelId;
    const ability = run.clearLevel(id);
    const shop = LEVEL_REWARD[id] ? STORY.shops[LEVEL_REWARD[id].ability].title : '';
    const message = ability
      ? `${ABILITY_TEXT[ability]} gained! ${shop} is open in the village, and a new portal awakens.`
      : 'You return to the village.';
    bus.emit('run:changed', {});

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(650, () => {
      this.scene.stop(SCENES.HUD);
      this.scene.start(SCENES.GAME, { levelId: 'hub', message });
    });
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  /** Also called by the pause button of the HUD. */
  pauseGame(): void {
    if (this.finished || this.dying || this.scene.isPaused()) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
