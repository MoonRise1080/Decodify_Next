import type Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { DECOR } from '@/core/animations';
import type { GameScene } from '@/scenes/GameScene';

/** Something that only stands there, on the floor of its tile. Without its picture nothing does. */
export function createDecor(
  scene: GameScene,
  x: number,
  y: number,
  kind: string,
): Phaser.GameObjects.GameObject {
  const key = `decor-${kind}`;
  if (!scene.textures.exists(key)) return scene.add.zone(x, y, 1, 1);
  const decor = scene.add
    .sprite(x, y + scene.level.tileSize / 2, key, 0)
    .setOrigin(0.5, 1)
    .setDepth(DEPTH.tiles - 1);
  // Each torch burns in its own time.
  if (key === DECOR.torch && scene.anims.exists(key))
    decor.play({ key, startFrame: Math.floor(x / 7) % DECOR.torchFrames });
  return decor;
}
