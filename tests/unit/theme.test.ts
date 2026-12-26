import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSET_MANIFEST } from '@/config/assets';
import { HUB } from '@/config/hub';
import { THEMES } from '@/config/theme';
import { allLevels } from '@/levels/worlds';

const layered = Object.entries(THEMES).flatMap(([name, { layers }]) =>
  layers ? [{ name, layers }] : [],
);

/** The file of an entry in the manifest, or undefined if one of the two is missing. */
const fileOf = (key: string) => {
  const path = `src/assets/${ASSET_MANIFEST.find((entry) => entry.key === key)?.file}`;
  return existsSync(path) ? path : undefined;
};

describe('painted backgrounds', () => {
  it('has all four stages', () => {
    const names = layered.map(({ name }) => name);
    expect(names).toEqual(expect.arrayContaining(['water', 'grove', 'thicket', 'castle']));
  });

  it('has the ground and the leaves its themes ask for', () => {
    const themes = Object.values(THEMES);
    const grounds = themes.flatMap(({ ground }) => (ground ? [ground, `${ground}-platform`] : []));
    expect(grounds).toEqual(expect.arrayContaining(['ground-autumn', 'ground-snow']));
    if (themes.some(({ leaves }) => leaves)) grounds.push('leaves');
    for (const key of grounds) expect(fileOf(key), key).toBeDefined();
  });

  it('has a picture for everything that stands around in a stage', () => {
    const kinds = allLevels().flatMap(({ objects = [] }) =>
      objects.filter(({ type }) => type === 'decor').map(({ kind }) => `decor-${kind}`),
    );
    expect(kinds).toContain('decor-torch');
    for (const key of new Set(kinds)) expect(fileOf(key), key).toBeDefined();
  });

  // One missing file and the whole stage falls back to shapes, without an error.
  it.each(layered)(
    '$name: every layer has its file, and together they reach the ground',
    ({ layers }) => {
      let covered = 0; // every row of the screen from the top down to here has a picture
      for (const { key, y } of layers) {
        const path = fileOf(key);
        expect(path, key).toBeDefined();
        const height = readFileSync(path!).readUInt32BE(20); // in the header of a PNG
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
