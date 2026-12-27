import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import type { GameScene } from '@/scenes/GameScene';
import { gameState } from '@/systems/GameState';
import { HealthBar } from '@/ui/HealthBar';
import { TouchControls } from '@/ui/TouchControls';
import { run } from '@/systems/RunState';
import type { GameEvents } from '@/types';

/** A boss's name above his health. */
interface BossBar {
  box: Phaser.GameObjects.Container;
  name: Phaser.GameObjects.Text;
  fill: Phaser.GameObjects.Rectangle;
}

/** Messages show right under the top strip, or lower while a bar is there. */
const TOAST_Y = { usual: 62, underBar: 98 };

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * It listens to the event bus rather than reaching into GameScene. That keeps
 * the HUD replaceable: delete this file and the game still runs.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private health!: HealthBar;
  private deathsText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private toastTimer?: Phaser.Time.TimerEvent;
  private gemsText!: Phaser.GameObjects.Text;
  /** Whoever is fighting. */
  private bossBar!: BossBar;
  /** Haradhon, while a shadow fights for him. */
  private waitingBar!: BossBar;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  /** The level it was made for. The e2e tests wait for it. */
  private levelId = '';

  constructor() {
    super(SCENES.HUD);
  }

  /** `hint` overrides the level's own (a return visit has a different one). */
  create(data: { levelId?: string; hint?: string }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, 54, 0x0b1220, 0.5)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(30, 27, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(48, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add.image(104, 27, 'gem').setDepth(DEPTH.hud);
    this.gemsText = this.add
      .text(118, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#bff6ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(160, 27, '', { fontFamily: GAME.MONO, fontSize: '13px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2, 16, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    this.health = new HealthBar(this, GAME.WIDTH - 59, 27);
    this.deathsText = this.add
      .text(this.health.left - 14, 27, '', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        color: '#dbe7ff',
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH - 24, 27, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => (this.scene.get(SCENES.GAME) as GameScene).pauseGame());

    this.toast = this.add
      // Top of the screen, under the HUD bar, see-through: never covers the hero.
      .text(GAME.WIDTH / 2, TOAST_Y.usual, '', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#ffffff',
        backgroundColor: '#0b122066',
        padding: { x: 12, y: 6 },
        align: 'center',
        wordWrap: { width: 640 },
      })
      .setShadow(0, 1, '#000000', 3, false, true)
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.bossBar = this.createBossBar(GAME.HEIGHT - 16);
    this.waitingBar = this.createBossBar(86);
    this.waitingBar.box.setScale(0.8).setAlpha(0.55);
    if (run.invincible) {
      this.add
        .text(GAME.WIDTH - 62, 50, 'INVINCIBLE', {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          color: '#ffd166',
        })
        .setOrigin(1, 0)
        .setDepth(DEPTH.hud);
    }
    this.refreshStats();

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('toast', ({ text }) => this.showToast(text)),
      bus.on('run:changed', () => this.refreshStats()),
      bus.on('boss:hp', (boss) => this.updateBoss(boss)),
    );

    const hint = data.hint ?? level?.hint;
    if (hint) {
      this.time.delayedCall(400, () => this.showToast(hint));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  private refreshStats(): void {
    this.coinsText.setText(`${run.coins}`);
    this.gemsText.setText(`${run.gems}`);
    const a = run.abilities;
    this.scoreText.setText(`SPD ${a.speed}  DMG ${a.damage}  HP ${a.health}${this.wager()}`);
    this.health.show(run.hp, run.maxHp);
    this.deathsText.setText(`Deaths ${run.deaths}`);
  }

  /** What the gambler holds, or what he owes. */
  private wager(): string {
    const { bet } = run;
    if (!bet) return '';
    if (!bet.times) return `  BET ${bet.coins}`;
    return bet.stage ? '  WON GEM' : `  WON ${bet.coins * bet.times}`;
  }

  private createBossBar(y: number): BossBar {
    const w = 420;
    const bg = this.add.rectangle(0, 0, w + 6, 18, 0x0b0508, 0.9).setStrokeStyle(2, 0x7a0f2a);
    const fill = this.add.rectangle(-w / 2, 0, w, 12, 0xd8324a).setOrigin(0, 0.5);
    const name = this.add
      .text(0, -16, '', { fontFamily: GAME.FONT, fontSize: '14px', color: '#ffd6d6' })
      .setOrigin(0.5, 1);
    const box = this.add
      .container(GAME.WIDTH / 2, y, [bg, fill, name])
      .setDepth(DEPTH.hud)
      .setVisible(false);
    return { box, name, fill };
  }

  private updateBoss({ name, hp, max, waiting }: GameEvents['boss:hp']): void {
    const [bar, other] = waiting
      ? [this.waitingBar, this.bossBar]
      : [this.bossBar, this.waitingBar];
    if (other.name.text === name) other.box.setVisible(false); // he moves from one to the other
    bar.name.setText(name);
    bar.fill.setScale(max > 0 ? hp / max : 0, 1);
    bar.box.setVisible(hp > 0);
    this.toast.setY(this.waitingBar.box.visible ? TOAST_Y.underBar : TOAST_Y.usual);
  }

  /** Show a message. Without a text, the one that is there goes. */
  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    this.toastTimer?.remove();
    this.toast.setText(text).setAlpha(0);
    if (!text) return;

    // Short messages leave sooner: ~1.8 s plus reading time, capped at 4.5 s.
    const hold = Math.min(4500, 1800 + text.length * 35);
    this.tweens.add({
      targets: this.toast,
      alpha: 0.92,
      duration: 160,
      onComplete: () => {
        this.toastTimer = this.time.delayedCall(hold, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 350 });
        });
      },
    });
  }
}
