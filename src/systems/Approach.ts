import { GAME } from '@/config/game';
import { fadeMusic } from '@/core/audio';
import { lookDown, type Drop } from '@/systems/lookDown';
import type { GameScene } from '@/scenes/GameScene';
import type { TilePoint } from '@/types';

/** The music takes this long to fall silent, ms. */
const HUSH_MS = 1200;

/** The way to the last boss: a long drop that can be seen before the jump, then silence until he wakes. */
export class Approach {
  private readonly drop: Drop;
  private hushed = false;

  constructor(
    private scene: GameScene,
    { x, y }: TilePoint,
  ) {
    const { level } = scene;
    const T = level.tileSize;
    const edge = (x + 1) * T;
    let floor = (y + 1) * T;
    while (floor < level.heightPx && !level.isSolidAt(edge + T / 2, floor)) floor += T;
    this.drop = { edge, top: (y + 1) * T, floor };
  }

  update(): void {
    const { player, cameras } = this.scene;
    const camera = cameras.main;
    const { edge, top } = this.drop;
    const feet = player.body.bottom;
    const slack = (camera.deadzone?.height ?? 0) / 2;
    camera.followOffset.y = -lookDown(
      this.drop,
      player.x,
      player.y,
      top - (feet - player.y),
      slack,
    );

    if (this.hushed || player.x < edge || feet < top + GAME.TILE_SIZE) return;
    this.hushed = true;
    fadeMusic(this.scene, HUSH_MS);
  }
}
