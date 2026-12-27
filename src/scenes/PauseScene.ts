import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { Button } from '@/ui/Button';
import { input } from '@/systems/InputManager';
import { run } from '@/systems/RunState';

/** Pause overlay. Runs above the frozen game scene. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    input.clearTransient();

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.72)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 132, 'PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '52px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    new Button(this, GAME.WIDTH / 2, 232, 'Resume', {
      primary: true,
      onClick: () => this.resume(),
    });
    new Button(this, GAME.WIDTH / 2, 292, 'Restart level', { onClick: () => this.restart() });
    new Button(this, GAME.WIDTH / 2, 352, 'Quit to level select', { onClick: () => this.quit() });

    // Leave the stage; pointless in the village itself.
    if (this.canLeave) {
      new Button(this, GAME.WIDTH / 2, 412, 'Return to village', { onClick: () => this.leave() });
    }

    const leaveHint = this.canLeave ? '      F  village' : '';
    this.add
      .text(GAME.WIDTH / 2, 470, `ESC / P  resume      R  restart      Q  quit${leaveHint}`, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-R', () => this.restart());
    this.input.keyboard?.on('keydown-Q', () => this.quit());
  }

  /** F comes from InputManager: it prevents the key's default, so Phaser never sees `keydown-F`. */
  override update(): void {
    if (input.consumeInteract() && this.canLeave) this.leave();
  }

  private get canLeave(): boolean {
    return this.levelId !== 'hub';
  }

  private resume(): void {
    input.clearTransient(); // keys pressed while paused must not act now
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private restart(): void {
    this.startLevel(this.levelId);
  }

  private leave(): void {
    this.startLevel('hub');
  }

  private startLevel(levelId: string): void {
    this.abandonLevel();
    this.scene.manager.start(SCENES.GAME, { levelId });
  }

  private quit(): void {
    this.abandonLevel();
    this.scene.manager.start(SCENES.LEVEL_SELECT);
  }

  /** Every way out of this menu but Resume gives up what he picked up in the stage. */
  private abandonLevel(): void {
    run.abandonLevel();
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
  }
}
