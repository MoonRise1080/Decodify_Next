import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import type { LevelDef, Theme, ThemeName, TileKind } from '@/types';

/**
 * Sneak peek of a level, shown in a hub portal's mirror once the portal opens.
 *
 * The hub art paints portals II-IV as broken mirrors. When one of them opens,
 * this covers the broken glass with a small view of its level: its painted
 * backdrop (or the theme's sky and scenery, if it has none), plus a real slice
 * of the level's map (one tile = 6 px). Built once per level as a canvas texture.
 */

/** Mirror opening of every hub arch, in px (measured from `bg-hub`). */
export const MIRROR = {
  width: 68,
  height: 143,
  /** Bottom edge of the glass, above the portal's floor. */
  bottomAboveFloor: 17,
};

const TILE = 6;
/** Map rows shown, counted up from the bottom of the level. */
const ROWS = 12;

/** The share of solid ground above which one big block fills the mirror. */
const MAX_SOLID = 0.4;

/** First map row shown (the lower part of the level, where the ground is). */
const firstRow = (level: LevelDef) => Math.max(0, level.map.length - ROWS);
type Ctx = CanvasRenderingContext2D;

const css = (color: number, alpha = 1): string =>
  `rgba(${(color >> 16) & 255},${(color >> 8) & 255},${color & 255},${alpha})`;

/** Blend two colours; t = 0 gives a, 1 gives b. */
function mix(a: number, b: number, t: number): number {
  const ch = (shift: number) =>
    Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Arched mirror outline: straight sides, round top. */
function archPath(ctx: Ctx): void {
  const { width: w, height: h } = MIRROR;
  const r = w / 2;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, r);
  ctx.arc(r, r, r, Math.PI, 0);
  ctx.lineTo(w, h);
  ctx.closePath();
}

/** Deterministic noise so every peek looks the same each visit. */
function rng(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

/** The window of the map with the most going on (platforms, hazards), and not just solid ground. */
function pickWindow(level: LevelDef, cols: number): number {
  const width = level.map[0]?.length ?? 0;
  const rows = level.map.length;
  const y0 = firstRow(level);
  let best = 1;
  let bestScore = -1;
  for (let x0 = 1; x0 + cols < width - 1; x0++) {
    let score = 0;
    let solid = 0;
    for (let y = y0; y < rows; y++) {
      for (let x = x0; x < x0 + cols; x++) {
        const kind = level.legend[level.map[y][x]];
        if (!kind) continue;
        if (kind === 'solid') solid++;
        if (kind !== 'solid') score += 2;
        else if (y < rows - 2) score += 1; // raised ground and floating blocks
      }
    }
    if (score > bestScore && solid <= MAX_SOLID * cols * (rows - y0)) {
      bestScore = score;
      best = x0;
    }
  }
  return best;
}

/** The colour of the painted ground. */
const SOIL = 0x231f19;

const HAZARD: Partial<Record<TileKind, number>> = {
  water: 0x3fa9d6,
  spike: 0xd8dde6,
  thorns: 0x6b8f3a,
  spring: 0xf2c14e,
};

/** The stage's painted backdrop, as it looks from its lowest place. False if it has none. */
function drawBackdrop(ctx: Ctx, textures: Phaser.Textures.TextureManager, theme: Theme): boolean {
  const layers = theme.layers ?? [];
  if (!layers.length || !layers.every(({ key }) => textures.exists(key))) return false;
  const scale = MIRROR.height / GAME.HEIGHT;
  const seen = MIRROR.width / scale;
  ctx.imageSmoothingEnabled = true; // much smaller than painted: without it, only stray pixels are left
  for (const { key, y } of layers) {
    const image = textures.get(key).getSourceImage() as HTMLImageElement;
    const { height } = image;
    ctx.drawImage(image, 0, 0, seen, height, 0, y * scale, MIRROR.width, height * scale);
  }
  ctx.imageSmoothingEnabled = false;
  return true;
}

/** Theme scenery behind the terrain: hills, trees, towers or waves. */
function drawScenery(ctx: Ctx, name: ThemeName, horizon: number): void {
  const theme = resolveTheme(name);
  const w = MIRROR.width;
  const rand = rng(name.length * 977);

  if (name === 'grove' || name === 'thicket') {
    // Rows of pines, far ones paler.
    const rowsOf = name === 'thicket' ? 3 : 2;
    for (let row = 0; row < rowsOf; row++) {
      const color = mix(theme.hillFar, theme.hillNear, row / Math.max(1, rowsOf - 1));
      ctx.fillStyle = css(color);
      const base = horizon - 6 + row * 8;
      for (let x = -4 + row * 3; x < w + 6; x += 7 + Math.floor(rand() * 4)) {
        const height = 22 + Math.floor(rand() * 16) - row * 3;
        ctx.beginPath();
        ctx.moveTo(x, base - height);
        ctx.lineTo(x - 6, base);
        ctx.lineTo(x + 6, base);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillRect(0, base, w, MIRROR.height);
    }
    if (name === 'thicket') {
      // Fireflies in the dark.
      ctx.fillStyle = css(theme.accent, 0.9);
      for (let i = 0; i < 9; i++)
        ctx.fillRect(Math.floor(rand() * w), 30 + Math.floor(rand() * 50), 1, 1);
    }
    return;
  }

  if (name === 'castle') {
    // The keep's towers against a red sky.
    ctx.fillStyle = css(theme.hillFar);
    ctx.fillRect(0, horizon - 10, w, MIRROR.height);
    ctx.fillStyle = css(theme.hillNear);
    const towers = [
      [6, 30, 12],
      [24, 52, 16],
      [46, 38, 12],
    ];
    for (const [x, height, tw] of towers) {
      const top = horizon - height;
      ctx.fillRect(x, top, tw, height);
      for (let b = 0; b < tw; b += 4) ctx.fillRect(x + b, top - 3, 2, 3); // battlements
      ctx.fillStyle = css(theme.accent, 0.85);
      ctx.fillRect(x + tw / 2 - 1, top + 8, 2, 3); // lit window
      ctx.fillStyle = css(theme.hillNear);
    }
    return;
  }

  // Default: two rolling hill bands (water adds a wave line).
  ctx.fillStyle = css(theme.hillFar);
  for (let x = -10; x < w + 20; x += 26) {
    ctx.beginPath();
    ctx.ellipse(x, horizon, 20, 14, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.fillRect(0, horizon, w, MIRROR.height);
  ctx.fillStyle = css(theme.hillNear);
  for (let x = 4; x < w + 20; x += 30) {
    ctx.beginPath();
    ctx.ellipse(x, horizon + 8, 22, 10, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.fillRect(0, horizon + 8, w, MIRROR.height);
  if (name === 'water') {
    ctx.fillStyle = css(theme.cloud, 0.6);
    for (let x = 0; x < w; x += 8) ctx.fillRect(x + ((x / 8) % 2) * 3, horizon + 12, 4, 1);
  }
}

/** Real slice of the level's map, anchored to the bottom of the glass. */
function drawTerrain(ctx: Ctx, level: LevelDef): void {
  const theme = resolveTheme(level.theme);
  const cols = Math.ceil(MIRROR.width / TILE);
  const rows = level.map.length;
  const y0 = firstRow(level);
  const x0 = pickWindow(level, cols);
  const top = MIRROR.height - (rows - y0) * TILE;
  const dirt = theme.layers ? SOIL : mix(theme.hillNear, 0x1a120c, 0.7);
  const grass = mix(theme.accent, 0xffffff, 0.15);
  const kindAt = (x: number, y: number) => level.legend[level.map[y]?.[x] ?? '.'];

  for (let y = y0; y < rows; y++) {
    for (let c = 0; c < cols; c++) {
      const kind = kindAt(x0 + c, y);
      if (!kind) continue;
      const px = c * TILE;
      const py = top + (y - y0) * TILE;
      if (kind === 'solid') {
        ctx.fillStyle = css(dirt);
        ctx.fillRect(px, py, TILE, TILE);
        if (kindAt(x0 + c, y - 1) !== 'solid') {
          ctx.fillStyle = css(grass);
          ctx.fillRect(px, py, TILE, 2);
        }
      } else if (kind === 'oneway') {
        ctx.fillStyle = css(0xb08050);
        ctx.fillRect(px, py, TILE, 3);
      } else {
        ctx.fillStyle = css(HAZARD[kind] ?? theme.accent);
        if (kind === 'water') ctx.fillRect(px, py + 1, TILE, TILE - 1);
        else {
          ctx.beginPath();
          ctx.moveTo(px, py + TILE);
          ctx.lineTo(px + TILE / 2, py + 1);
          ctx.lineTo(px + TILE, py + TILE);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }
}

function drawPeek(ctx: Ctx, textures: Phaser.Textures.TextureManager, level: LevelDef): void {
  const theme = resolveTheme(level.theme ?? 'meadow');

  ctx.save();
  archPath(ctx);
  ctx.clip();

  if (!drawBackdrop(ctx, textures, theme)) drawSky(ctx, level, theme);
  drawTerrain(ctx, level);
  drawGlass(ctx);
  ctx.restore();
}

/** Sky and scenery in the colours of a theme without a painted backdrop. */
function drawSky(ctx: Ctx, level: LevelDef, theme: Theme): void {
  const { width: w, height: h } = MIRROR;
  const dark = Boolean(theme.dark);

  // Sky, lighter toward the horizon.
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, css(mix(theme.sky, 0x000000, 0.25)));
  sky.addColorStop(0.6, css(mix(theme.sky, theme.cloud, dark ? 0.15 : 0.35)));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Moon for dark levels, sun otherwise.
  ctx.fillStyle = css(dark ? theme.accent : 0xfff3c4, dark ? 0.55 : 0.8);
  ctx.beginPath();
  ctx.arc(w * 0.72, 26, dark ? 6 : 8, 0, Math.PI * 2);
  ctx.fill();
  if (!dark) {
    ctx.fillStyle = css(theme.cloud, 0.8);
    ctx.fillRect(6, 38, 18, 3);
    ctx.fillRect(10, 36, 10, 2);
  }

  drawScenery(ctx, level.theme ?? 'meadow', h - (level.map.length - firstRow(level)) * TILE + 18);
}

/** Glass: a portal-blue veil, two highlights and a soft dark rim. */
function drawGlass(ctx: Ctx): void {
  const { width: w, height: h } = MIRROR;
  ctx.fillStyle = css(0x7fe0ff, 0.08);
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = css(0xffffff, 0.22);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(10, 60);
  ctx.lineTo(30, 20);
  ctx.moveTo(14, 74);
  ctx.lineTo(20, 62);
  ctx.stroke();
  archPath(ctx);
  ctx.strokeStyle = css(0x0b1420, 0.45);
  ctx.lineWidth = 3;
  ctx.stroke();
}

/** Texture key of a level's peek, built on first use. */
export function peekTexture(scene: Phaser.Scene, level: LevelDef): string {
  const key = `peek-${level.id}`;
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, MIRROR.width, MIRROR.height);
  if (!texture) return key;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  drawPeek(ctx, scene.textures, level);
  texture.refresh();
  return key;
}

/**
 * Show `level` in the mirror of the arch centred on `x`, standing on `floor`.
 * Drawn just above the background art, so it hides the broken glass.
 */
export function addPortalPeek(
  scene: Phaser.Scene,
  x: number,
  floor: number,
  level: LevelDef,
): Phaser.GameObjects.Image {
  return scene.add
    .image(x, floor - MIRROR.bottomAboveFloor, peekTexture(scene, level))
    .setOrigin(0.5, 1)
    .setDepth(DEPTH.background + 1);
}
