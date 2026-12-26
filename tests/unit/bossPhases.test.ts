import { describe, expect, it } from 'vitest';
import { BOSSES, bossHp } from '@/content/bosses';
import { BossPhases } from '@/systems/BossPhases';

const PHASES = BOSSES.haradhon.phases!;

/** Hit a boss until he dies. Returns where his health stood each time he answered. */
function beat(maxHp: number, damage: number): number[] {
  const phases = new BossPhases(PHASES, maxHp);
  const stops: number[] = [];
  let hp = maxHp;
  for (let hits = 0; hp > 0; hits++) {
    expect(hits, 'hits needed').toBeLessThan(10_000);
    hp -= phases.limit(damage, hp);
    const answer = phases.begin(hp);
    if (!answer) continue;
    expect(answer).toBe(PHASES[stops.length]!.answer);
    stops.push(hp / maxHp);
    // While he answers, nothing hurts him and nothing else begins.
    expect(phases.limit(damage, hp)).toBeCloseTo(0);
    expect(phases.begin(hp)).toBeNull();
    phases.end();
  }
  return stops;
}

describe('BossPhases', () => {
  // From a hero without upgrades to one who kills with a single blow, and with odd fractions.
  it.each([0.1, 1, 1.5, 4 / 3, 6.18, 18, 1000])('answers at every mark, at %d damage', (damage) => {
    for (const heroDamage of [1, 1.5, 4.5]) {
      const stops = beat(bossHp('haradhon', 'boss', heroDamage), damage);
      expect(stops).toHaveLength(PHASES.length);
      stops.forEach((stop, i) => expect(stop).toBeCloseTo(PHASES[i]!.at, 4));
    }
  });

  it('lets a boss without phases be hurt as usual', () => {
    const phases = new BossPhases([], 20);
    expect(phases.limit(45, 20)).toBe(20);
    expect(phases.begin(0)).toBeNull();
    expect(phases.now).toBeUndefined();
  });

  it('is in a phase from the moment it begins', () => {
    const phases = new BossPhases(PHASES, 100);
    expect(phases.now).toBeUndefined();
    phases.begin(75);
    expect(phases.now).toBe(PHASES[0]);
    phases.end();
    expect(phases.now).toBe(PHASES[0]);
  });
});

describe('the phases of Haradhon', () => {
  it('call his sons in order, then the dark', () => {
    expect(PHASES.map(({ at }) => at)).toEqual([0.75, 0.5, 0.25, 0.1]);
    const sons = PHASES.map(({ answer }) =>
      answer.flatMap((step) => (step.do === 'call' ? [step.son] : [])),
    );
    expect(sons).toEqual([['son1'], ['son2'], ['son3'], []]);
    expect(PHASES[3]!.answer[1]).toMatchObject({ do: 'dark' });
  });

  it('end with an opening, or his health would stay locked', () => {
    for (const { answer } of PHASES) {
      const rests = answer.filter((step) => step.do === 'rest');
      expect(rests).toHaveLength(1);
      expect(rests[0]!.ms).toBeGreaterThanOrEqual(1300);
    }
  });

  it('bring attacks from the dark again and again only in the last quarter, three in a row at the end', () => {
    expect(PHASES.map(({ blind }) => blind?.length ?? 0)).toEqual([0, 0, 1, 3]);
  });

  it('bring one attack from the dark as soon as the second son is beaten', () => {
    const inTheDark = PHASES.map(
      ({ answer }) => answer.filter((step) => step.do === 'swing').length,
    );
    expect(inTheDark).toEqual([0, 1, 0, 3]);
    const steps = PHASES[1]!.answer.map((step) => step.do);
    const back = ['watch', 'land', 'dark', 'lurk', 'warn', 'swing', 'light', 'rest'];
    expect(steps.slice(steps.indexOf('watch'), steps.indexOf('rest') + 1)).toEqual(back);
  });

  it('bring bats only between the second and the third son, never in the dark', () => {
    expect(PHASES.map(({ bats }) => bats ?? 0)).toEqual([0, 2, 0, 0]);
  });
});
