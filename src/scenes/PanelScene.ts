import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { input } from '@/systems/InputManager';

/**
 * A window over the paused village: the shops, and the people who talk. The number keys
 * choose; F, Esc and P close it.
 */
export abstract class PanelScene extends Phaser.Scene {
  protected panel!: Phaser.GameObjects.Rectangle;
  protected heading!: Phaser.GameObjects.Text;

  /** The key 1 or 2 was pressed. */
  protected abstract choose(key: 1 | 2): void;

  protected openPanel(title: string, width: number, height: number): void {
    bus.emit('toast', { text: '' }); // a message would lie over the window
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;
    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05070c, 0.75)
      .setOrigin(0)
      .setDepth(DEPTH.overlay);
    this.panel = this.add
      .rectangle(cx, cy, width, height, 0x1a1420, 0.97)
      .setStrokeStyle(3, 0xffb457)
      .setDepth(DEPTH.overlay);
    this.heading = this.add
      .text(cx, cy - height / 2 + 25, title, {
        fontFamily: GAME.FONT,
        fontSize: '28px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const kb = this.input.keyboard;
    kb?.on('keydown-ONE', () => this.choose(1));
    kb?.on('keydown-TWO', () => this.choose(2));
    for (const key of ['ESC', 'P']) kb?.on(`keydown-${key}`, () => this.close());
  }

  /** F comes from InputManager: it prevents the key's default, so Phaser never sees `keydown-F`. */
  override update(): void {
    if (input.consumeInteract()) this.close();
  }

  private close(): void {
    input.clearTransient(); // keys pressed in here must not act now
    this.scene.stop();
    this.scene.resume(SCENES.GAME);
  }
}
