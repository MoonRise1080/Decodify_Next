import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { HUB } from '@/config/hub';
import type { GameScene } from '@/scenes/GameScene';
import { input } from '@/systems/InputManager';

export interface HubSpotOptions {
  /** Centre and width of the trigger, px. */
  x: number;
  width: number;
  /** How high above the floor the prompt ends, px. */
  promptY: number;
  prompt: string;
  /** The window that F opens over the paused village. */
  scene: string;
  data: object;
}

/** A place in the village where F opens a window: an invisible trigger and a prompt. */
export class HubSpot {
  private zone: Phaser.GameObjects.Zone;
  private prompt: Phaser.GameObjects.Text;

  constructor(
    private scene: GameScene,
    private options: HubSpotOptions,
  ) {
    const { x, width, promptY, prompt } = options;
    this.zone = scene.add.zone(x, HUB.floorY - 40, width, 90);
    scene.physics.add.existing(this.zone, true);
    this.prompt = scene.add
      .text(x, HUB.floorY - promptY, prompt, {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        color: '#fff4c2',
        align: 'center',
        backgroundColor: '#0d1117cc',
        padding: { x: 8, y: 5 },
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.effects)
      .setVisible(false);
  }

  /** The hero stands here, so the prompt shows. */
  get shown(): boolean {
    return this.prompt.visible;
  }

  /** Shows the prompt while the hero stands here. Returns true if he pressed F. */
  update(): boolean {
    const inside = this.scene.physics.overlap(this.scene.player, this.zone);
    this.prompt.setVisible(inside);
    if (!inside || !input.consumeInteract()) return false;
    this.scene.scene.pause();
    this.scene.scene.launch(this.options.scene, this.options.data);
    return true;
  }
}
