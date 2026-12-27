import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { WATER } from '@/core/animations';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/** Floor spikes. Overlapping them kills the player. */
export class Spikes extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  /** `submerged`: more of the same lies above, so its surface does not show here. */
  constructor(
    scene: GameScene,
    x: number,
    y: number,
    texture: string = TEX.spike,
    submerged = false,
  ) {
    super(scene, x, y, texture);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.hazards);

    // Only the sharp lower half hurts; standing next to spikes is safe.
    this.body.setSize(28, texture === 'water' ? 22 : 15);
    this.body.setOffset(2, texture === 'water' ? 10 : 15);
    scene.groups.hazards.add(this);

    // Only the painted water has these; the placeholder is a single still picture.
    if (texture !== 'water' || !scene.anims.exists(WATER.anim)) return;
    if (submerged) this.setFrame(WATER.deepFrame);
    else this.play(WATER.anim);
  }
}
