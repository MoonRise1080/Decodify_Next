import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BOSS_SCALE, BOSSES, type BossId } from '@/content/bosses';

/** Width and height of a PNG, from its header. */
function pngSize(file: string): { width: number; height: number } {
  const path = fileURLToPath(new URL(`../../src/assets/${file}`, import.meta.url));
  const data = readFileSync(path);
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

describe.each(Object.keys(BOSSES) as BossId[])('boss sheet of %s', (id) => {
  const { sheet, anims, attacks } = BOSSES[id];
  const rows = [...Object.values(anims), ...Object.values(attacks)];

  it('has the size its numbers describe', () => {
    expect(pngSize(sheet.file)).toEqual({
      width: sheet.frame.width * sheet.columns,
      height: sheet.frame.height * rows.length,
    });
  });

  it('uses every row once, within its columns', () => {
    expect(rows.map(({ row }) => row).sort((a, b) => a - b)).toEqual(rows.map((_, i) => i));
    for (const { frames } of rows) expect(frames).toBeLessThanOrEqual(sheet.columns);
  });

  it('winds up before the weapon connects', () => {
    for (const { windup, impact, frames } of Object.values(attacks)) {
      expect(windup).toBeGreaterThan(0);
      expect(impact).toBeGreaterThanOrEqual(windup);
      expect(impact).toBeLessThan(frames);
    }
  });

  it('keeps the body and every hit area inside the drawing', () => {
    expect(sheet.feet).toBeLessThanOrEqual(sheet.frame.height);
    expect(sheet.body.h).toBeLessThanOrEqual(sheet.tall);
    for (const { hitbox } of Object.values(attacks)) {
      expect(hitbox.reach).toBeLessThanOrEqual(sheet.frame.width / 2);
      expect(hitbox.back).toBeLessThanOrEqual(sheet.frame.width / 2);
      expect(hitbox.height).toBeLessThanOrEqual(sheet.feet);
    }
  });

  it('strikes from as far away as he starts to fight', () => {
    const reach = Math.max(...Object.values(attacks).map(({ hitbox }) => hitbox.reach));
    expect(reach * BOSS_SCALE).toBeGreaterThanOrEqual(BOSSES[id].close);
  });

  it('holds one of his hurt frames while stunned', () => {
    expect(anims.hurt.stun).toBeGreaterThanOrEqual(0);
    expect(anims.hurt.stun).toBeLessThan(anims.hurt.frames);
  });

  it('waits until the hero can see him, and wakes before the hero can strike', () => {
    // The hero sees about 390 px ahead, or 230 px in the dark Thicket, and reaches 106 px.
    expect(BOSSES[id].wake).toBeLessThan(id === 'son3' ? 230 : 390);
    expect(BOSSES[id].wake).toBeGreaterThan(106 + (sheet.body.w * BOSS_SCALE) / 2);
  });
});
