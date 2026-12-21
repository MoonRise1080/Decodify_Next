import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { TouchControls } from '@/ui/TouchControls';
import { run } from '@/systems/RunState';

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * It listens to the event bus rather than reaching into GameScene. That keeps
 * the HUD replaceable: delete this file and the game still runs.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private toastTimer?: Phaser.Time.TimerEvent;
  private gemsText!: Phaser.GameObjects.Text;
  private comboWindowText!: Phaser.GameObjects.Text;
  private bossBar!: Phaser.GameObjects.Container;
  private bossFill!: Phaser.GameObjects.Rectangle;
  private bossName!: Phaser.GameObjects.Text;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string }): void {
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

    this.livesText = this.add
      .text(GAME.WIDTH - 62, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#ff8ba5' })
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
      .on('pointerdown', () => this.pauseGame());

    this.toast = this.add
      // Top of the screen, under the HUD bar, see-through: never covers the hero.
      .text(GAME.WIDTH / 2, 62, '', {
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

    // Debug: remaining time in the open combo window, top right under the HUD bar.
    this.comboWindowText = this.add
      .text(GAME.WIDTH - 24, 68, 'COMBO WINDOW\n0 ms', {
        fontFamily: GAME.MONO,
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#ffd166',
        align: 'right',
        backgroundColor: '#0b1220cc',
        padding: { x: 10, y: 6 },
        lineSpacing: 2,
      })
      .setOrigin(1, 0)
      .setDepth(DEPTH.hud);

    this.createBossBar();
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
      bus.on('boss:hp', ({ name, hp, max }) => this.updateBoss(name, hp, max)),
      bus.on('combo:window', ({ remaining }) => this.updateComboWindow(remaining)),
    );

    if (level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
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
    this.scoreText.setText(`SPD ${a.speed}  DMG ${a.damage}  HP ${a.health}`);
    const filled = '♥'.repeat(run.hp);
    const empty = '♡'.repeat(Math.max(0, run.maxHp - run.hp));
    this.livesText.setText(run.maxHp > 10 ? `♥ ${run.hp}/${run.maxHp}` : filled + empty);
  }

  private createBossBar(): void {
    const w = 420;
    const bg = this.add.rectangle(0, 0, w + 6, 18, 0x0b0508, 0.9).setStrokeStyle(2, 0x7a0f2a);
    this.bossFill = this.add.rectangle(-w / 2, 0, w, 12, 0xd8324a).setOrigin(0, 0.5);
    this.bossName = this.add
      .text(0, -16, '', { fontFamily: GAME.FONT, fontSize: '14px', color: '#ffd6d6' })
      .setOrigin(0.5, 1);
    this.bossBar = this.add
      .container(GAME.WIDTH / 2, GAME.HEIGHT - 16, [bg, this.bossFill, this.bossName])
      .setDepth(DEPTH.hud)
      .setVisible(false);
  }

  private updateComboWindow(remainingMs: number): void {
    const ms = Math.max(0, Math.ceil(remainingMs));
    this.comboWindowText.setText(`COMBO WINDOW\n${ms} ms`).setColor(ms > 0 ? '#ffd166' : '#9fb4cc');
  }

  private updateBoss(name: string, hp: number, max: number): void {
    if (max <= 0 || hp <= 0) {
      this.bossBar.setVisible(false);
      return;
    }
    this.bossBar.setVisible(true);
    this.bossName.setText(name);
    this.bossFill.setScale(hp / max, 1);
  }

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    this.toastTimer?.remove();
    this.toast.setText(text).setAlpha(0);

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

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
