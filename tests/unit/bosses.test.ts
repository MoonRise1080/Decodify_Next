import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BOSS_LOOKS, BOSS_SCALE, bossHp, BOSSES, scaledHp, type BossId } from '@/content/bosses';
import { SIGHT } from '@/systems/mist';
import { RunState } from '@/systems/RunState';

/** Width and height of a PNG, from its header. */
function pngSize(file: string): { width: number; height: number } {
  const path = fileURLToPath(new URL(`../../src/assets/${file}`, import.meta.url));
  const data = readFileSync(path);
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

describe.each(Object.keys(BOSSES) as BossId[])('boss sheet of %s', (id) => {
  const { sheet, anims, attacks } = BOSSES[id];
  const rows = [...Object.values(anims), ...Object.values(attacks)];

  it('has the size its numbers describe, and so has his shadow', () => {
    const looks = BOSS_LOOKS.filter((look) => look.id === id);
    expect(looks.map(({ shadow }) => shadow)).toEqual(id === 'haradhon' ? [false] : [false, true]);
    for (const { file } of looks) {
      expect(pngSize(file), file).toEqual({
        width: sheet.frame.width * sheet.columns,
        height: sheet.frame.height * rows.length,
      });
    }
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
    // The hero sees about 390 px ahead, or `SIGHT` in the fog of the Thicket, and reaches 106 px.
    expect(BOSSES[id].wake).toBeLessThan(id === 'son3' ? SIGHT : 390);
    expect(BOSSES[id].wake).toBeGreaterThan(106 + (sheet.body.w * BOSS_SCALE) / 2);
  });
});

describe('health that follows the hero’s damage', () => {
  const SONS = ['son1', 'son2', 'son3'] as const;

  it('grows half as fast as the damage', () => {
    expect(scaledHp(32, 1)).toBe(32);
    expect(scaledHp(32, 2)).toBe(48);
    expect(scaledHp(32, 4.5)).toBe(88);
  });

  it('is that of Haradhon and of the shadows on return visits, not of the sons themselves', () => {
    expect([1.5, 4.5].map((damage) => bossHp('haradhon', 'boss', damage))).toEqual([70, 154]);
    for (const id of SONS) {
      const { hp } = BOSSES[id];
      expect(bossHp(id, 'shadow', 1)).toBe(hp * 2);
      expect(bossHp(id, 'shadow', 2)).toBe(hp * 3);
      expect(bossHp(id, 'boss', 4.5)).toBe(hp);
    }
  });

  it('is, for the sons Haradhon calls, the one they had until the hero buys damage', () => {
    const run = new RunState();
    for (const level of ['ghat', 'grove', 'thicket'] as const) run.clearLevel(level);
    for (const id of SONS) {
      const { hp } = BOSSES[id];
      for (const damage of [1, run.damage]) expect(bossHp(id, 'summoned', damage)).toBe(hp);
    }
    expect(SONS.map((id) => bossHp(id, 'summoned', 3))).toEqual([22, 30, 33]);
    expect(SONS.map((id) => bossHp(id, 'summoned', 4.5))).toEqual([28, 39, 42]);
  });

  it('makes every upgrade shorten the fight', () => {
    for (let damage = 1; damage < 4.5; damage += 0.5) {
      const now = scaledHp(32, damage) / damage;
      expect(scaledHp(32, damage + 0.5) / (damage + 0.5)).toBeLessThan(now);
    }
  });
});
