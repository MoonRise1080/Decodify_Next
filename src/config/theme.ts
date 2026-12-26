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
  /** Level 2: The Pale Grove (light forest). */
  grove: {
    sky: 0x9fd6b0,
    hillFar: 0x6fb07a,
    hillNear: 0x4a8f55,
    cloud: 0xf2fbe8,
    accent: 0xd8f27a,
    bg: 'bg-grove',
  },
  /** Level 3: The Black Thicket (deep forest). */
  thicket: {
    sky: 0x0f1a14,
    hillFar: 0x1a2b20,
    hillNear: 0x24392a,
    cloud: 0x3f5a44,
    accent: 0x9be36a,
    bg: 'bg-thicket',
    dark: true,
  },
  /** Level 4: Haradhon's Keep. */
  castle: {
    sky: 0x1c0f1e,
    hillFar: 0x3a1f33,
    hillNear: 0x4f2a3c,
    cloud: 0x8a3b4c,
    accent: 0xff5a5a,
    bg: 'bg-castle',
    dark: true,
  },
};

export function resolveTheme(name?: string): Theme {
  if (name && name in THEMES) return THEMES[name as ThemeName];
  return THEMES.meadow;
}
