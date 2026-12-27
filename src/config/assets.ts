import { BOSS_LOOKS, BOSSES } from '@/content/bosses';

/**
 * Asset manifest: texture key -> art file in `src/assets/`.
 *
 * Every key already has a generated placeholder (src/core/textures.ts or a
 * placeholder generator). If the matching file exists, PreloadScene replaces
 * the placeholder with it; if not, the placeholder stays. Files are discovered
 * at build time with `import.meta.glob`, so a missing file never causes a 404.
 *
 * To add art, save the file at `src/assets/<path below>`.
 */
export interface AssetEntry {
  /** Texture key used everywhere in code. */
  key: string;
  /** Path relative to `src/assets/`. */
  file: string;
  /** Set for spritesheets; omit for single images. */
  frame?: { width: number; height: number };
}

export const ASSET_MANIFEST: AssetEntry[] = [
  // Fire knight strip, packed from the Elementals: Fire Knight pack (see src/content/player.ts).
  { key: 'hero', file: 'hero/hero.png', frame: { width: 216, height: 108 } },
  { key: 'npc', file: 'npc-captive/captive.png' },
  { key: 'walker', file: 'enemy-crawler/crawler.png', frame: { width: 32, height: 32 } },
  { key: 'coin', file: 'gold/gold.png' },
  { key: 'goal', file: 'portal/portal.png' },
  // Ground of the stages, one frame per arrangement of neighbours (see systems/ground.ts).
  { key: 'ground', file: 'tiles/ground.png', frame: { width: 32, height: 32 } },
  { key: 'ground-platform', file: 'tiles/ground-platform.png', frame: { width: 32, height: 32 } },
  { key: 'ground-autumn', file: 'tiles/ground-autumn.png', frame: { width: 32, height: 32 } },
  {
    key: 'ground-autumn-platform',
    file: 'tiles/ground-autumn-platform.png',
    frame: { width: 32, height: 32 },
  },
  { key: 'ground-snow', file: 'tiles/ground-snow.png', frame: { width: 32, height: 32 } },
  {
    key: 'ground-snow-platform',
    file: 'tiles/ground-snow-platform.png',
    frame: { width: 32, height: 32 },
  },
  { key: 'leaves', file: 'tiles/leaves.png', frame: { width: 8, height: 8 } },
  { key: 'platform', file: 'tiles/raft.png' },
  // Frames 0-19 are the moving surface, frame 20 is the water below it.
  { key: 'water', file: 'tiles/water.png', frame: { width: 32, height: 32 } },
  // Layers of the Ghat, far to near (see config/theme.ts).
  { key: 'bg-ghat-sky', file: 'backgrounds/ghat/sky.png' },
  { key: 'bg-ghat-clouds', file: 'backgrounds/ghat/clouds.png' },
  { key: 'bg-ghat-mountains', file: 'backgrounds/ghat/mountains.png' },
  { key: 'bg-ghat-bank', file: 'backgrounds/ghat/bank.png' },
  { key: 'bg-ghat-river', file: 'backgrounds/ghat/river.png' },
  { key: 'bg-ghat-near', file: 'backgrounds/ghat/near.png' },
  // Layers of the Grove.
  { key: 'bg-grove-sky', file: 'backgrounds/grove/sky.png' },
  { key: 'bg-grove-clouds', file: 'backgrounds/grove/clouds.png' },
  { key: 'bg-grove-mountains', file: 'backgrounds/grove/mountains.png' },
  { key: 'bg-grove-far', file: 'backgrounds/grove/far.png' },
  { key: 'bg-grove-wood', file: 'backgrounds/grove/wood.png' },
  { key: 'bg-grove-near', file: 'backgrounds/grove/near.png' },
  // Layers of the Thicket.
  { key: 'bg-thicket-sky', file: 'backgrounds/thicket/sky.png' },
  { key: 'bg-thicket-far', file: 'backgrounds/thicket/far.png' },
  { key: 'bg-thicket-wood', file: 'backgrounds/thicket/wood.png' },
  { key: 'bg-thicket-near', file: 'backgrounds/thicket/near.png' },
  // How thick the fog is where (systems/Fog.ts). It repeats in both directions.
  { key: 'bg-thicket-fog', file: 'backgrounds/thicket/fog.png' },
  // Layers of the Keep, also behind the title.
  { key: 'bg-keep-sky', file: 'backgrounds/keep/sky.png' },
  { key: 'bg-keep-clouds', file: 'backgrounds/keep/clouds.png' },
  { key: 'bg-keep-mountains', file: 'backgrounds/keep/mountains.png' },
  { key: 'bg-keep-far', file: 'backgrounds/keep/far.png' },
  { key: 'bg-keep-wood', file: 'backgrounds/keep/wood.png' },
  { key: 'bg-keep-near', file: 'backgrounds/keep/near.png' },
  // What stands along the walk to Haradhon (entities/Decor.ts). No placeholders.
  { key: 'decor-torch', file: 'decor/torch.png', frame: { width: 32, height: 32 } },
  { key: 'decor-angel', file: 'decor/angel.png' },
  { key: 'decor-statue', file: 'decor/statue.png' },
  { key: 'decor-grave1', file: 'decor/grave1.png' },
  { key: 'decor-grave2', file: 'decor/grave2.png' },
  { key: 'decor-grave3', file: 'decor/grave3.png' },
  // The hero's health (ui/HealthBar.ts). Without it the bar is plain.
  { key: 'hud-health', file: 'hud/health.png' },
  { key: 'bg-hub', file: 'backgrounds/hub.png' },
  // Shops-open copy of the Hub's middle screen. No placeholder: only drawn when
  // the file exists. Composed from the GandalfHardcore pack (see config/hub.ts).
  { key: 'bg-hub-shops-open', file: 'backgrounds/hub-shops-open.png' },
  // Boss sheets: one row per animation, described in src/content/bosses.ts.
  ...BOSS_LOOKS.map(({ id, key, file }) => ({ key, file, frame: BOSSES[id].sheet.frame })),
];

const FOUND = import.meta.glob('../assets/**/*.{png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

/** URL of a manifest file if it exists in `src/assets/`, otherwise undefined. */
export function assetUrl(file: string): string | undefined {
  return FOUND[`../assets/${file}`];
}
