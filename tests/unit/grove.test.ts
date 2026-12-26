import { describe, expect, it } from 'vitest';
import { TUNING } from '@/config/physics';
import { ABILITY_EFFECT, ABILITY_MAX } from '@/config/run';
import grove from '@/levels/grove/grove.json';

const TILE = 32;
/** `DODGE` in Hero.ts, and how long a hit stuns him (`hurt` in PLAYER_SPEC). In px/s and s. */
const DODGE = { speed: 560, lasts: 0.17, protects: 0.32 };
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

  // The best he can do: take a hit, run on while he blinks, dodge just before that ends, jump while
  // the dodge still protects him, and dodge again in the air. If this fails because he got faster,
  // the spikes have to get longer.
  it('are longer than the fastest hero can get', () => {
    const run = TUNING.maxRun * (1 + ABILITY_EFFECT.speedPerLevel * (ABILITY_MAX - 1));
    const jump = (2 * TUNING.jumpVelocity) / TUNING.gravity;
    // A dodge in the air holds him up, then he falls from rest. That gains most late in the jump.
    const dodgeAt = jump * (0.5 + Math.SQRT1_2 / 2);
    const inTheAir = dodgeAt + DODGE.lasts + Math.sqrt(dodgeAt * (jump - dodgeAt));
    const onTheGround = TUNING.invulnMs / 1000 + DODGE.protects - STUN;
    const dodges = 2 * DODGE.lasts * (DODGE.speed - run);
    expect(length * TILE).toBeGreaterThan(run * (onTheGround + inTheAir) + dodges);
  });
});
