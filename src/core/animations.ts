import Phaser from 'phaser';
import { TEX } from '@/core/textures';
import type { PlayerSpec } from '@/content/player';

/** The water sheet: `surface` frames of moving water, then the still water below it. */
export const WATER = { key: 'water', anim: 'water-flow', surface: 20, deepFrame: 20 } as const;

/** What stands around in a stage (entities/Decor.ts). The torch burns, the rest are single pictures. */
export const DECOR = { torch: 'decor-torch', torchFrames: 6 } as const;

/**
 * Animation definitions, built from the player spec so that swapping the hero
 * sheet is a data change rather than a code change.
 */
export function registerAnimations(scene: Phaser.Scene, spec: PlayerSpec): void {
  const frames = (indices: number[]) => indices.map((frame) => ({ key: spec.texture, frame }));

  const rate = spec.frameRates ?? {};

  create(scene, 'player-idle', frames(spec.anims.idle), rate.idle ?? 3, -1);
  create(scene, 'player-run', frames(spec.anims.run), spec.runFrameRate, -1);
  create(scene, 'player-jump', frames(spec.anims.jump), rate.jump ?? 1, 0);
  create(scene, 'player-fall', frames(spec.anims.fall), rate.fall ?? 1, -1);
  create(scene, 'player-hurt', frames(spec.anims.hurt), rate.hurt ?? 1, 0);
  if (spec.anims.death?.length) {
    create(scene, 'player-death', frames(spec.anims.death), rate.death ?? 10, 0);
  }

  // Attack chain: a full swing+recover clip per step at the step's frame rate,
  // plus the separate swing/recover clips.
  spec.combo?.forEach((step, i) => {
    create(scene, comboAnimKey(i, 'swing'), frames(step.swing), step.frameRate, 0);
    create(scene, comboAnimKey(i, 'recover'), frames(step.recover), step.frameRate, 0);
    create(
      scene,
      comboAnimKey(i, 'full'),
      frames([...step.swing, ...step.recover]),
      step.frameRate,
      0,
    );
  });

  create(
    scene,
    'walker-walk',
    [
      { key: TEX.walker, frame: 0 },
      { key: TEX.walker, frame: 1 },
    ],
    6,
    -1,
  );

  // Without its sheet, `water` is a placeholder of one frame.
  if (scene.textures.exists(WATER.key) && scene.textures.get(WATER.key).has(`${WATER.deepFrame}`)) {
    const surface = Array.from({ length: WATER.surface }, (_, frame) => ({
      key: WATER.key,
      frame,
    }));
    create(scene, WATER.anim, surface, 10, -1);
  }

  if (scene.textures.exists(DECOR.torch)) {
    const flame = Array.from({ length: DECOR.torchFrames }, (_, frame) => ({
      key: DECOR.torch,
      frame,
    }));
    create(scene, DECOR.torch, flame, 10, -1);
  }
}

function create(
  scene: Phaser.Scene,
  key: string,
  frames: Phaser.Types.Animations.AnimationFrame[],
  frameRate: number,
  repeat: number,
): void {
  if (scene.anims.exists(key)) return;
  scene.anims.create({ key, frames, frameRate, repeat });
}

/** Animation key of a combo step's swing, recover, or full (swing+recover) clip. */
export function comboAnimKey(step: number, part: 'swing' | 'recover' | 'full'): string {
  return `player-atk${step + 1}-${part}`;
}
