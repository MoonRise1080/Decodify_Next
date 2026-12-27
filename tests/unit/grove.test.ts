import { describe, expect, it } from 'vitest';
import { DASH, TUNING } from '@/config/physics';
import { ABILITY_EFFECT, ABILITY_MAX, SKILLS } from '@/config/run';
import grove from '@/levels/grove/grove.json';

const TILE = 32;
/** How long a hit stuns him, in s (`hurt` in PLAYER_SPEC). */
const STUN = 6 / 14;

/** They bar the way from the long platform to the pillar, so that everybody goes round by the last spring. */
describe('the brown spikes of the Grove', () => {
  const { map } = grove;
  const row = map.findIndex((line) => line.includes('^'));
  const [first, last] = [map[row].indexOf('^'), map[row].lastIndexOf('^')];
  const length = last - first + 1;

  it('cover their platform up to its end, without a place to land between them', () => {
    expect(map[row].slice(first, last + 1)).toBe('^'.repeat(length));
    expect(map[row + 1].slice(first, last + 2)).toBe(`${'#'.repeat(length)}.`);
  });

  // The best he can do: take a hit, run on while spikes cannot hurt him, jump just before that
  // ends, and dash as often as he can, once of that in the air. However long he is safe from
  // enemies after a hit, spikes count only the usual time (Player.hurt). If this fails because he
  // got faster, the spikes have to get longer.
  it('are longer than the fastest hero can get', () => {
    const run = TUNING.maxRun * (1 + ABILITY_EFFECT.speedPerLevel * (ABILITY_MAX - 1));
    const jump = (2 * TUNING.jumpVelocity) / TUNING.gravity;
    const dash = DASH.durationMs / 1000;
    // A dash in the air holds him up, then he falls from rest. That gains most late in the jump.
    const dashAt = jump * (0.5 + Math.SQRT1_2 / 2);
    const inTheAir = dashAt + dash + Math.sqrt(dashAt * (jump - dashAt));
    const time = TUNING.invulnMs / 1000 - STUN + inTheAir;
    const dashes = 1 + Math.floor((time * 1000) / Math.min(...SKILLS.dash.levels));
    const farthest = run * time + dashes * dash * (DASH.speed - run);
    expect(length * TILE).toBeGreaterThan(farthest);
  });
});
