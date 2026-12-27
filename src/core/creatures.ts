import Phaser from 'phaser';
import { BOSS_LOOKS, BOSSES, type BossAnim, type BossLook } from '@/content/bosses';

/**
 * Sprite specs for every creature/NPC strip (enemies, bosses, captives,
 * shopkeepers). Frames are horizontal strips; `body` is the hitbox inside one
 * frame at scale 1. If an art file is missing, a coloured placeholder strip
 * of the same size is generated so nothing breaks.
 */
export interface CreatureArt {
  key: string;
  file: string;
  frame: number;
  frames: number;
  fps: number;
  body: { w: number; h: number; x: number; y: number };
  /** Placeholder colour, or the colour of the glow. */
  color: string;
  /** In place of a file: the strip with this key, and a glow painted round it. */
  glowOf?: string;
}

/** Someone in the village. They all stand on the same body, in other clothes. */
function villager(key: string, color: string): CreatureArt {
  const body = { w: 17, h: 43, x: 23, y: 21 };
  return { key, file: `npc-village/${key}.png`, frame: 64, frames: 5, fps: 5, body, color };
}

export const CREATURES = {
  slime: { key: 'enemy-slime', file: 'enemy-slime/walk.png', frame: 156, frames: 6, fps: 8, body: { w: 34, h: 20, x: 61, y: 68 }, color: '#4cc25a' },
  rat: { key: 'enemy-rat', file: 'enemy-rat/run.png', frame: 70, frames: 8, fps: 14, body: { w: 34, h: 16, x: 18, y: 26 }, color: '#4a4f6a' },
  bat: { key: 'enemy-bat', file: 'enemy-bat/fly.png', frame: 87, frames: 11, fps: 14, body: { w: 30, h: 22, x: 29, y: 34 }, color: '#6a2a3a' },
  goldenBat: { key: 'enemy-bat-gold', file: '', glowOf: 'enemy-bat', frame: 87, frames: 11, fps: 14, body: { w: 30, h: 22, x: 29, y: 34 }, color: '#ffc83d' },
  mimic: { key: 'enemy-mimic', file: 'enemy-mimic/walk.png', frame: 146, frames: 6, fps: 9, body: { w: 36, h: 24, x: 55, y: 58 }, color: '#8a5a4a' },
  captive1: { key: 'captive-1', file: 'npc-captive/captive-1.png', frame: 128, frames: 6, fps: 6, body: { w: 30, h: 66, x: 48, y: 62 }, color: '#4a6a3a' },
  captive2: { key: 'captive-2', file: 'npc-captive/captive-2.png', frame: 128, frames: 7, fps: 6, body: { w: 30, h: 66, x: 48, y: 62 }, color: '#5a4a6a' },
  captive3: { key: 'captive-3', file: 'npc-captive/captive-3.png', frame: 128, frames: 6, fps: 6, body: { w: 30, h: 66, x: 48, y: 62 }, color: '#6a5a3a' },
  spirit: { key: 'spirit', file: 'bosses/spirit.png', frame: 80, frames: 4, fps: 12, body: { w: 44, h: 32, x: 20, y: 46 }, color: '#8a3ac0' },
  trader1: { key: 'trader-1', file: 'npc-shop/trader-1.png', frame: 128, frames: 6, fps: 6, body: { w: 30, h: 70, x: 40, y: 58 }, color: '#3a3a6a' },
  trader2: { key: 'trader-2', file: 'npc-shop/trader-2.png', frame: 128, frames: 14, fps: 8, body: { w: 30, h: 70, x: 40, y: 58 }, color: '#6a3a3a' },
  trader3: { key: 'trader-3', file: 'npc-shop/trader-3.png', frame: 128, frames: 6, fps: 6, body: { w: 30, h: 70, x: 40, y: 58 }, color: '#3a6a5a' },
  gambler: villager('gambler', '#5a2a8a'),
  gemKeeper: villager('gem-keeper', '#2a5a8a'),
  guide: villager('guide', '#2a6ab0'),
  fencer: villager('fencer', '#a02a3a'),
  storyteller: villager('storyteller', '#b09060'),
  watcher: villager('watcher', '#6a4a90'),
  gravedigger: villager('gravedigger', '#6a7468'),
  elder: villager('elder', '#d6d6dc'),
  dancer: villager('dancer', '#e2603c'),
  woodcutter: villager('woodcutter', '#c44038'),
  bookkeeper: villager('bookkeeper', '#5a82aa'),
  stableboy: villager('stableboy', '#2a8a3a'),
  cook: villager('cook', '#3a9a4a'),
  idler: villager('idler', '#60aaa0'),
} satisfies Record<string, CreatureArt>;

export type CreatureId = keyof typeof CREATURES;

export function animKey(id: CreatureId): string {
  return `${CREATURES[id].key}-loop`;
}

/** `warn` is the wind-up of an attack; without it, an attack's key is its swing. */
export function bossAnimKey(look: BossLook, anim: BossAnim, warn = false): string {
  return `${look.key}-${anim}${warn ? '-warn' : ''}`;
}

/** Placeholders for missing strips, glowing strips + small generated textures (gem, water, thorns, warning). */
export function createCreaturePlaceholders(scene: Phaser.Scene): void {
  for (const art of Object.values(CREATURES) as CreatureArt[]) {
    if (scene.textures.exists(art.key)) continue;
    const tex = scene.textures.createCanvas(art.key, art.frame * art.frames, art.frame);
    if (!tex) continue;
    const ctx = tex.getContext();
    if (art.glowOf) {
      // Painted once, here: a glow of Phaser's own (preFX) is worked out anew in every frame.
      const strip = scene.textures.get(art.glowOf).getSourceImage() as CanvasImageSource;
      ctx.shadowColor = art.color;
      ctx.shadowBlur = 6;
      for (let coat = 0; coat < 3; coat++) ctx.drawImage(strip, 0, 0); // one is lost in a light sky
    } else {
      for (let i = 0; i < art.frames; i++) {
        ctx.fillStyle = art.color;
        const b = art.body;
        ctx.fillRect(i * art.frame + b.x, b.y - (i % 2), b.w, b.h);
      }
    }
    tex.refresh();
    for (let i = 0; i < art.frames; i++) tex.add(i, 0, i * art.frame, 0, art.frame, art.frame);
  }

  for (const { id, shadow, key } of BOSS_LOOKS) {
    if (scene.textures.exists(key)) continue;
    const { sheet, anims, attacks } = BOSSES[id];
    const { frame, columns, feet, body } = sheet;
    const rows = Object.keys(anims).length + Object.keys(attacks).length;
    const tex = scene.textures.createCanvas(key, frame.width * columns, frame.height * rows);
    if (!tex) continue;
    const ctx = tex.getContext();
    ctx.fillStyle = shadow ? '#3a2a5a' : '#8a2a4a';
    for (let i = 0; i < columns * rows; i++) {
      const x = (i % columns) * frame.width;
      const y = Math.floor(i / columns) * frame.height;
      ctx.fillRect(x + (frame.width - body.w) / 2, y + feet - body.h, body.w, body.h);
      tex.add(i, 0, x, y, frame.width, frame.height);
    }
    tex.refresh();
  }

  // The mark over a boss that is about to attack.
  canvas(scene, 'warning', 12, 30, (ctx) => {
    ctx.fillStyle = '#1a0508';
    ctx.fillRect(1, 0, 10, 20);
    ctx.fillRect(1, 21, 10, 9);
    ctx.fillStyle = '#ff3b30';
    ctx.fillRect(3, 2, 6, 16);
    ctx.fillRect(3, 23, 6, 5);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(3, 2, 3, 12);
  });

  // The mark before an attack that sends ghosts: a ghost around the exclamation mark.
  canvas(scene, 'warning-ghosts', 28, 34, (ctx) => {
    const ghost = (inset: number, color: string) => {
      ctx.fillStyle = color;
      for (let x = inset; x < 28 - inset; x += 2) {
        const side = Math.abs(x + 1 - 14) / (14 - inset);
        const top = inset + (14 - inset) * (1 - Math.sqrt(Math.max(0, 1 - side * side)));
        const foot = Math.floor(x / 4) % 2 === 0 ? 34 - inset : 30 - inset;
        ctx.fillRect(x, Math.round(top / 2) * 2, 2, foot - Math.round(top / 2) * 2);
      }
    };
    ghost(0, '#1a0520');
    ghost(2, '#c45cff');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(12, 7, 4, 11);
    ctx.fillRect(12, 21, 4, 4);
  });

  canvas(scene, 'gem', 20, 20, (ctx) => {
    ctx.fillStyle = '#7ef2ff';
    ctx.beginPath();
    ctx.moveTo(10, 1);
    ctx.lineTo(19, 8);
    ctx.lineTo(10, 19);
    ctx.lineTo(1, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffffaa';
    ctx.fillRect(7, 5, 4, 3);
    ctx.strokeStyle = '#1b5a7a';
    ctx.stroke();
  });

  canvas(scene, 'water', 32, 32, (ctx) => {
    ctx.fillStyle = '#1f6fa8cc';
    ctx.fillRect(0, 6, 32, 26);
    ctx.fillStyle = '#7fd4f4';
    ctx.fillRect(0, 6, 32, 3);
    ctx.fillStyle = '#ffffff66';
    ctx.fillRect(6, 12, 8, 2);
    ctx.fillRect(20, 20, 7, 2);
  });

  canvas(scene, 'thorns', 32, 32, (ctx) => {
    ctx.fillStyle = '#2d4a24';
    ctx.fillRect(0, 22, 32, 10);
    ctx.fillStyle = '#7a3a5a';
    for (let x = 2; x < 32; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, 24);
      ctx.lineTo(x + 3, 8 + (x % 3) * 3);
      ctx.lineTo(x + 6, 24);
      ctx.fill();
    }
  });

}

export function registerCreatureAnims(scene: Phaser.Scene): void {
  for (const id of Object.keys(CREATURES) as CreatureId[]) {
    const art = CREATURES[id] as CreatureArt;
    const key = animKey(id);
    if (scene.anims.exists(key) || !scene.textures.exists(art.key)) continue;
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNumbers(art.key, { start: 0, end: art.frames - 1 }),
      frameRate: art.fps,
      repeat: -1,
    });
  }
  registerBossAnims(scene);
}

/**
 * One animation per sheet row. An attack is split into its wind-up and its swing, and
 * `hurt` is only the frame he holds while stunned.
 */
function registerBossAnims(scene: Phaser.Scene): void {
  for (const look of BOSS_LOOKS) {
    const { sheet, anims, attacks } = BOSSES[look.id];
    const add = (key: string, row: number, from: number, to: number, fps: number, repeat = 0) => {
      if (scene.anims.exists(key)) return;
      const start = row * sheet.columns;
      scene.anims.create({
        key,
        frames: scene.anims.generateFrameNumbers(look.key, {
          start: start + from,
          end: start + to,
        }),
        frameRate: fps,
        repeat,
      });
    };
    for (const [name, anim] of Object.entries(anims)) {
      const key = bossAnimKey(look, name as BossAnim);
      if (name === 'hurt') add(key, anim.row, anims.hurt.stun, anims.hurt.stun, anim.fps);
      else add(key, anim.row, 0, anim.frames - 1, anim.fps, name === 'death' ? 0 : -1);
    }
    for (const [name, a] of Object.entries(attacks)) {
      add(bossAnimKey(look, name as BossAnim, true), a.row, 0, a.windup - 1, a.fps);
      add(bossAnimKey(look, name as BossAnim), a.row, a.windup, a.frames - 1, a.fps);
    }
  }
}

function canvas(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  draw(tex.getContext());
  tex.refresh();
}

/** Size a physics body to the art's hitbox at the sprite's current scale. */
export function fitBody(sprite: Phaser.Physics.Arcade.Sprite, id: CreatureId): void {
  const b = (CREATURES[id] as CreatureArt).body;
  const body = sprite.body as Phaser.Physics.Arcade.Body;
  // Arcade sizes are in unscaled frame pixels; Phaser applies the scale.
  body.setSize(b.w, b.h, false);
  body.setOffset(b.x, b.y);
}
