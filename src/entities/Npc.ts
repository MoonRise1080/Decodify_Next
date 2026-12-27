import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';
import { SpeechBox } from '@/ui/SpeechBox';

export interface NpcOptions {
  name: string;
  lines: string[];
  /** Optional texture key. Defaults to the built-in robot. */
  texture?: string;
}

/**
 * A friendly NPC who speaks when the hero comes near.
 *
 * This is the smallest possible "my own content" example: give it a name and
 * some lines in level JSON and it is alive. See docs/CHALLENGES.md.
 */
export class Npc extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly npcName: string;
  private lines: string[];
  private lineIndex = 0;
  private nextTalkAt = 0;
  private words?: SpeechBox;
  private label: Phaser.GameObjects.Text;

  constructor(scene: GameScene, x: number, y: number, options: NpcOptions) {
    super(scene, x, y, options.texture ?? TEX.npc);
    this.npcName = options.name;
    this.lines = options.lines.length > 0 ? options.lines : ['...'];

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.npcs);
    this.body.setSize(26, 28);
    this.body.setOffset(3, 4);
    scene.groups.npcs.add(this);

    this.label = scene.add
      .text(x, y + 19, this.npcName, {
        fontFamily: GAME.FONT,
        fontSize: '11px',
        color: '#dbe7ff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.npcs);

    this.once('destroy', () => {
      this.label.destroy();
      this.words?.destroy();
    });
  }

  /**
   * Replace the dialogue and restart at the first line.
   *
   * Use this for dynamic dialogue: give the NPC fallback lines in level JSON,
   * then swap in generated lines when (and if) they arrive. See docs/AI.md.
   */
  setLines(lines: string[]): void {
    if (lines.length === 0) return;
    this.lines = lines;
    this.lineIndex = 0;
  }

  /** Show the next line. Ignored if the player is still reading. */
  talk(time: number): void {
    if (time < this.nextTalkAt) return;
    this.nextTalkAt = time + 1200;

    const line = this.lines[this.lineIndex % this.lines.length];
    this.lineIndex += 1;
    this.words?.close();
    this.words = new SpeechBox(this.scene, line, () => ({ x: this.x, y: this.y - 24 }), {
      holdMs: 3600,
    });
  }
}
