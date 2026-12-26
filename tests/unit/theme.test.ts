import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSET_MANIFEST } from '@/config/assets';
import { HUB } from '@/config/hub';
import { THEMES } from '@/config/theme';

const layered = Object.entries(THEMES).flatMap(([name, { layers }]) =>
  layers ? [{ name, layers }] : [],
);

describe('painted backgrounds', () => {
  it('has the Ghat', () => {
    expect(layered.map(({ name }) => name)).toContain('water');
  });

  // One missing file and the whole stage falls back to shapes, without an error.
  it.each(layered)(
    '$name: every layer has its file, and together they reach the ground',
    ({ layers }) => {
      let covered = 0; // every row of the screen from the top down to here has a picture
      for (const { key, y } of layers) {
        const file = ASSET_MANIFEST.find((entry) => entry.key === key)?.file;
        const path = `src/assets/${file}`;
        expect(existsSync(path), `${key}: ${path}`).toBe(true);
        const height = readFileSync(path).readUInt32BE(20); // in the header of a PNG
        if (y <= covered) covered = Math.max(covered, y + height);
      }
      expect(covered).toBeGreaterThan(HUB.floorY);
    },
  );

  it.each(layered)('$name: near layers scroll faster than far ones', ({ layers }) => {
    const scrolls = layers.map(({ scroll }) => scroll);
    expect(scrolls).toEqual([...scrolls].sort((a, b) => a - b));
    expect(scrolls.at(-1)).toBeLessThan(1); // slower than the ground
  });
});
