import { describe, expect, it } from 'vitest';
import { BOSSES } from '@/content/bosses';
import { CELL, density, paintMist, SIGHT, type MistView, type Pattern } from '@/systems/mist';

const THICKNESS = [0, 0.25, 0.5, 0.75, 1];
/** A paddle or a ledge can be this far away when the hero has to jump to it, px. */
const FARTHEST_JUMP = 190;

describe('how much the fog hides', () => {
  it('leaves everything close to him clear, even in the thickest bank', () => {
    for (const thick of THICKNESS) {
      for (let px = 0; px <= 120; px += 10) expect(density(px, thick)).toBeLessThan(0.15);
    }
  });

  it('hides what is far from him, even in the widest gap', () => {
    for (const thick of THICKNESS) {
      for (let px = 340; px <= 1000; px += 60) expect(density(px, thick)).toBe(1);
    }
  });

  it('shows him the Eldest Son before he wakes, and where his next jump leads', () => {
    expect(density(BOSSES.son3.wake, 1)).toBeLessThan(0.15);
    expect(density(FARTHEST_JUMP, 1)).toBeLessThan(0.55);
    expect(density(FARTHEST_JUMP, 0.5)).toBeLessThan(0.1);
  });

  it('grows with the distance and with the thickness', () => {
    for (let px = 0; px < 400; px += 10) {
      expect(density(px + 10, 0.5)).toBeGreaterThanOrEqual(density(px, 0.5));
      expect(density(px, 0.9)).toBeGreaterThanOrEqual(density(px, 0.1));
    }
    expect(density(SIGHT, 0.5)).toBeCloseTo(0.5);
  });
});

describe('the picture of the fog', () => {
  const [columns, rows] = [200, 120];
  /** Eight cells wide and high: thick and thin fog in turns. */
  const banks: Pattern = {
    width: 8,
    height: 8,
    values: Uint8Array.from({ length: 64 }, (_, i) => (i % 8 < 4 ? 40 : 210)),
  };
  const trunk: Pattern = { width: 50, height: 1, values: new Uint8Array(50) };
  trunk.values[10] = 255;

  const paint = (change: Partial<MistView> = {}) => {
    const pixels = new Uint32Array(columns * rows);
    const layer = { pattern: banks, x: 3.5, y: 2 };
    paintMist(pixels, { columns, rows, hero: { x: 100, y: 60 }, banks: [layer, layer], ...change });
    const at = (x: number, y: number) => {
      const [red, green, blue, alpha] = new Uint8Array(pixels.buffer, (y * columns + x) * 4, 4);
      return { light: red! + green! + blue!, alpha: alpha! };
    };
    return { pixels, at };
  };

  it('is clear around the hero, wherever he stands on the screen, and thick far away', () => {
    for (const hero of [
      { x: 100, y: 60 },
      { x: 20, y: 90 },
    ]) {
      const { at } = paint({ hero });
      expect(at(hero.x, hero.y).alpha).toBeLessThan(0.15 * 255);
      expect(at(hero.x + 340 / CELL, hero.y).alpha).toBe(255);
    }
  });

  it('repeats without a seam, so it can drift for ever', () => {
    const moved = { pattern: banks, x: 3.5 - 8 * 1000, y: 2 + 8 * 1000 };
    expect(paint({ banks: [moved, moved] }).pixels).toEqual(paint().pixels);
  });

  it('shows the trunks behind it, but not through it', () => {
    const [plain, wooded] = [paint(), paint({ trunks: { pattern: trunk, x: 0, y: 0 } })];
    expect(wooded.at(10, 5).light).toBeLessThan(plain.at(10, 5).light);
    expect(wooded.at(20, 5).light).toBe(plain.at(20, 5).light);
    expect(wooded.at(10, 5).alpha).toBe(255);
  });
});
