import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { Theme } from '@/types';

/** True when the theme's level-sized art exists and paints the floor itself. */
export function paintsFloor(scene: Phaser.Scene, theme: Theme): boolean {
  return Boolean(theme.bgWorld && theme.bg && scene.textures.exists(theme.bg));
}

/**
 * The painted layers fit the lowest screen of a map. On a map taller than the screen all but the
 * sky sink by this share of the way up, so that the river stays below the ground.
 */
const SINK = 0.45;

/**
 * The backdrop of a scene: the theme's painted layers, else its picture, else shapes drawn from
 * its colours, which need no files.
 */
export function createBackground(
  scene: Phaser.Scene,
  theme: Theme,
  widthPx: number,
  heightPx: number = GAME.HEIGHT,
): void {
  scene.cameras.main.setBackgroundColor(theme.sky);

  if (theme.layers?.every(({ key }) => scene.textures.exists(key))) {
    theme.layers.forEach(({ key, y, scroll }, i) => {
      const { width } = scene.textures.getFrame(key);
      const sink = scroll > 0 ? SINK : 0;
      const lowest = Math.max(0, heightPx - GAME.HEIGHT);
      const end = Math.max(0, widthPx - GAME.WIDTH) * scroll + GAME.WIDTH;
      for (let x = 0; x < end; x += width) {
        scene.add
          .image(x, y + lowest * sink, key)
          .setOrigin(0)
          .setScrollFactor(scroll, sink)
          .setDepth(DEPTH.background + i);
      }
    });
    return;
  }

  // Real background art (if supplied) replaces the procedural layers.
  if (theme.bg && scene.textures.exists(theme.bg)) {
    const image = scene.add.image(0, 0, theme.bg).setOrigin(0).setDepth(DEPTH.background);
    // World-space art (the Hub) scrolls with the level at its native size.
    if (!theme.bgWorld) image.setDisplaySize(GAME.WIDTH, GAME.HEIGHT).setScrollFactor(0);
    return;
  }

  if (theme.dark) {
    const motes = scene.add.graphics().setScrollFactor(0.05).setDepth(DEPTH.background);
    let s = 11;
    for (let i = 0; i < 70; i++) {
      s = (s * 9301 + 49297) % 233280;
      const x = (s / 233280) * (GAME.WIDTH + widthPx * 0.05);
      s = (s * 9301 + 49297) % 233280;
      const y = (s / 233280) * GAME.HEIGHT * 0.7;
      motes.fillStyle(theme.accent, 0.25 + (i % 3) * 0.15);
      motes.fillCircle(x, y, 1 + (i % 2));
    }
  }

  // Sun / moon, pinned to the camera.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);
  sun.fillStyle(0xffffff, 0.18);
  sun.fillCircle(GAME.WIDTH - 150, 110, 80);
  sun.fillStyle(0xffffff, 0.3);
  sun.fillCircle(GAME.WIDTH - 150, 110, 52);

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.fillStyle(theme.hillFar, 1);
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  near.fillStyle(theme.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  clouds.fillStyle(theme.cloud, 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }
}
