import type { Theme, ThemeName } from '@/types';

/**
 * Visual themes. A level picks one with `"theme": "cave"`.
 *
 * Colours are plain numbers so you can pass them straight to Phaser.
 * Add a theme here and it is instantly usable in any level JSON.
 */
export const THEMES: Record<ThemeName, Theme> = {
  meadow: {
    sky: 0x7dc4e8,
    hillFar: 0x9fd39a,
    hillNear: 0x6fb56a,
    cloud: 0xf6fbff,
    accent: 0x3f8f4a,
  },
  cave: {
    sky: 0x191a2b,
    hillFar: 0x2b2d46,
    hillNear: 0x3a3d5c,
    cloud: 0x4b4e73,
    accent: 0x8f7bd8,
  },
  dusk: {
    sky: 0x3b2b57,
    hillFar: 0x5b3f74,
    hillNear: 0x7c4f7e,
    cloud: 0xf0b8a8,
    accent: 0xe38f5c,
  },
  /**
   * Haradhon's village: the hub with the campsite, shops and portals.
   * `bg-hub` is a 2880x540 world-space image (see src/config/hub.ts).
   * Colours match the daylight art for the procedural fallback.
   */
  hub: {
    sky: 0x86c9d6,
    hillFar: 0x8fa5c4,
    hillNear: 0x5a6a3a,
    cloud: 0xf6fbff,
    accent: 0xffb457,
    bg: 'bg-hub',
    bgWorld: true,
  },
  /** Level 1: The Drowned Ghat. */
  water: {
    sky: 0x4f8fb8,
    hillFar: 0x3c7396,
    hillNear: 0x2a5878,
    cloud: 0xd8ecf6,
    accent: 0x5fd0e8,
    layers: [
      { key: 'bg-ghat-sky', y: 0, scroll: 0 },
      { key: 'bg-ghat-clouds', y: 84, scroll: 0.04 },
      { key: 'bg-ghat-mountains', y: 201, scroll: 0.08 },
      { key: 'bg-ghat-bank', y: 259, scroll: 0.18 },
      { key: 'bg-ghat-river', y: 410, scroll: 0.3 },
      { key: 'bg-ghat-near', y: 295, scroll: 0.5 },
    ],
  },
  /**
   * Level 2: The Pale Grove, on a pale and windy autumn day. Made for running: its near trees pass
   * faster than anything in the other stages.
   */
  grove: {
    sky: 0xf1e5c9,
    hillFar: 0xcfc09a,
    hillNear: 0xb9683a,
    cloud: 0xfffaf0,
    accent: 0xd89a3a,
    ground: 'ground-autumn',
    leaves: true,
    layers: [
      { key: 'bg-grove-sky', y: 0, scroll: 0 },
      { key: 'bg-grove-clouds', y: 92, scroll: 0.04 },
      { key: 'bg-grove-mountains', y: 186, scroll: 0.08 },
      { key: 'bg-grove-far', y: 251, scroll: 0.2 },
      { key: 'bg-grove-wood', y: 230, scroll: 0.42 },
      { key: 'bg-grove-near', y: 231, scroll: 0.7 },
    ],
  },
  /**
   * Level 3: The Black Thicket, a wood in pale fog so thick that the hero only sees what is close
   * (systems/Fog.ts). Before anything darker the bats would vanish.
   */
  thicket: {
    sky: 0x0f1a14,
    hillFar: 0x1a2b20,
    hillNear: 0x24392a,
    cloud: 0x3f5a44,
    accent: 0x9be36a,
    dark: true,
    fog: true,
    layers: [
      { key: 'bg-thicket-sky', y: 0, scroll: 0 },
      { key: 'bg-thicket-far', y: 199, scroll: 0.15 },
      { key: 'bg-thicket-wood', y: 232, scroll: 0.38 },
      { key: 'bg-thicket-near', y: -180, scroll: 0.62 },
    ],
  },
  /**
   * Level 4: Haradhon's Keep, the way up to the castle in the snow, under a red evening. Pale towards
   * the horizon, so that the enemies stand out. Also the backdrop of the title.
   */
  castle: {
    sky: 0x1c0f1e,
    hillFar: 0x3a1f33,
    hillNear: 0x4f2a3c,
    cloud: 0x8a3b4c,
    accent: 0xcfe2f2, // the snow
    dark: true,
    ground: 'ground-snow',
    layers: [
      { key: 'bg-keep-sky', y: 0, scroll: 0 },
      { key: 'bg-keep-clouds', y: 60, scroll: 0.04 },
      { key: 'bg-keep-mountains', y: 128, scroll: 0.08 },
      { key: 'bg-keep-far', y: 269, scroll: 0.2 },
      { key: 'bg-keep-wood', y: 304, scroll: 0.42 },
      { key: 'bg-keep-near', y: 256, scroll: 0.62 },
    ],
  },
};

export function resolveTheme(name?: string): Theme {
  if (name && name in THEMES) return THEMES[name as ThemeName];
  return THEMES.meadow;
}
