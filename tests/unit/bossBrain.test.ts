import { describe, expect, it } from 'vitest';
import { BOSSES, type BossId } from '@/content/bosses';
import type { BossPhase } from '@/systems/BossPhases';
import {
  BossBrain,
  type BossPlan,
  type BossSense,
  type BossStep,
  type BrainOptions,
} from '@/systems/BossBrain';

const STEP = 1000 / 60;
const IDS = Object.keys(BOSSES) as BossId[];

/** A boss standing in the open, with the hero in front of him. */
const OPEN: BossSense = {
  distance: 300,
  close: false,
  ahead: 300,
  heroAbove: 0,
  grounded: true,
  end: null,
  wounded: false,
  canSummon: false,
  guarded: false,
  blind: [],
};
const NEAR: BossSense = { ...OPEN, distance: 70, close: true, ahead: 70 };

interface Started {
  at: number;
  step: BossStep;
}

function brainOf(id: BossId, options: BrainOptions = {}): BossBrain {
  const { plan, attacks, hover } = BOSSES[id];
  return new BossBrain(plan, attacks, { gait: hover ? 'float' : 'stalk', ...options });
}

/** Play `ms` of a fight. `see` gets the step being played and how long it has lasted. */
function play(
  brain: BossBrain,
  ms: number,
  see: (step: BossStep | null, elapsed: number, now: number) => BossSense,
  delta = STEP,
): Started[] {
  const started: Started[] = [];
  let since = 0;
  for (let now = 0; now < ms; now += delta) {
    for (const step of brain.update(delta, see(brain.step, now - since, now))) {
      started.push({ at: now, step });
      since = now;
    }
  }
  return started;
}

/** Off the ground while floating, and for the first half second of a leap or dive. */
function flying(base: BossSense) {
  let grounded = true;
  return (step: BossStep | null, elapsed: number): BossSense => {
    if (step?.do === 'float') grounded = false;
    if (step?.do === 'leap' || step?.do === 'dive') grounded = elapsed > 500;
    return { ...base, grounded };
  };
}

const names = (started: Started[]) => started.map(({ step }) => step.do);

/** A brain that plays just these steps, then rests. */
function script(...steps: BossStep[]): BossBrain {
  const plan: BossPlan = (_see, turn) => (turn === 0 ? steps : [{ do: 'rest', ms: 1e6 }]);
  return new BossBrain(plan, BOSSES.son2.attacks);
}

/** Play a script. He first comes closer; that ends at once, because the hero is close. */
function playScript(
  brain: BossBrain,
  ms: number,
  see: (step: BossStep | null, elapsed: number) => BossSense,
  delta = STEP,
): Started[] {
  const start: BossSense = { ...OPEN, close: true };
  const all = play(brain, ms, (step, elapsed) => (step ? see(step, elapsed) : start), delta);
  return all.filter(({ step }) => step.do !== 'stalk');
}

/** The first move a boss chooses after `turn` others, up to his rest. */
function move(id: BossId, see: Partial<BossSense>, turn = 0, wary = false): BossStep[] {
  const steps = BOSSES[id].plan({ ...OPEN, ...see }, turn, wary);
  const end = steps.findIndex((step) => step.do === 'rest');
  return end < 0 ? steps : steps.slice(0, end);
}

describe('BossBrain', () => {
  it('lands a hit when the weapon connects, then holds the end of the swing', () => {
    const brain = script({ do: 'swing', attack: 'attack3' }, { do: 'rest', ms: 100 });
    const started = playScript(brain, 2000, () => NEAR);
    const { windup, impact, frames, fps } = BOSSES.son2.attacks.attack3!;
    expect(names(started).slice(0, 3)).toEqual(['swing', 'strike', 'rest']);
    const [swing, strike, rest] = started;
    expect(strike!.at - swing!.at).toBeCloseTo(((impact - windup) / fps) * 1000, -2);
    expect(rest!.at - strike!.at).toBeCloseTo(((frames - impact) / fps) * 1000 + 200, -2);
  });

  it('passes the shockwave of a swing on to its strike', () => {
    const brain = script({ do: 'swing', attack: 'attack1', wave: 'both' });
    const started = playScript(brain, 1000, () => NEAR);
    const strike = started.find(({ step }) => step.do === 'strike');
    expect(strike!.step).toEqual({ do: 'strike', attack: 'attack1', wave: 'both' });
  });

  it('does not land from a leap before leaving the ground', () => {
    // On a 240 Hz screen three of four frames have no physics step, so he still
    // seems to stand on the ground just after take-off.
    const brain = script({ do: 'leap', attack: 'attack1' }, { do: 'rest', ms: 100 });
    const started = playScript(
      brain,
      2000,
      (step, elapsed) =>
        step?.do === 'leap' ? { ...OPEN, grounded: elapsed < 20 || elapsed > 700 } : OPEN,
      1000 / 240,
    );
    expect(names(started).slice(0, 2)).toEqual(['leap', 'rest']);
    expect(started[1]!.at - started[0]!.at).toBeGreaterThan(690);
  });

  it('gives up on a landing that never comes', () => {
    const brain = script({ do: 'dive' }, { do: 'rest', ms: 100 });
    const started = playScript(brain, 4000, () => ({ ...OPEN, grounded: false }));
    expect(names(started).slice(0, 2)).toEqual(['dive', 'rest']);
  });

  it('counts frame time, so a paused game pauses the fight', () => {
    const brain = script({ do: 'warn', pose: 'attack1', ms: 500 }, { do: 'rest', ms: 100 });
    brain.update(STEP, NEAR);
    expect(brain.step?.do).toBe('warn');
    for (let i = 0; i < 1000; i++) brain.update(0, NEAR);
    expect(brain.step?.do).toBe('warn');
  });

  it('is not frozen by a plan made only of instant steps', () => {
    const brain = new BossBrain(() => [{ do: 'summon' }], {});
    expect(brain.update(1000, NEAR).length).toBeLessThanOrEqual(10);
  });

  describe('a stun', () => {
    const STUN = 250;
    /** Play a script and hit him every `every` ms, from `from` ms on. */
    const hitting = (brain: BossBrain, ms: number, from: number, every = 1e9): Started[] => {
      let next = from;
      return play(brain, ms, (step, _elapsed, now) => {
        if (step && now >= next) {
          next += every;
          brain.stun(STUN);
        }
        return NEAR;
      }).filter(({ step }) => step.do !== 'stalk');
    };

    it('holds up a wind-up, but does not cancel it', () => {
      const warned = (hitAt: number) => {
        const brain = script(
          { do: 'warn', pose: 'attack1', ms: 500 },
          { do: 'swing', attack: 'attack1' },
        );
        const started = hitting(brain, 2000, hitAt);
        expect(names(started).slice(0, 3)).toEqual(['warn', 'swing', 'strike']);
        return started[1]!.at - started[0]!.at;
      };
      expect(warned(1e9)).toBeCloseTo(500, -2);
      expect(warned(200) - warned(1e9)).toBeCloseTo(STUN, -2);
    });

    it('does not make an opening longer', () => {
      const rested = (every: number) => {
        const brain = script({ do: 'rest', ms: 2000 }, { do: 'warn', pose: 'attack1', ms: 400 });
        const started = hitting(brain, 5000, 100, every);
        expect(names(started).slice(0, 2)).toEqual(['rest', 'warn']);
        return started[1]!.at - started[0]!.at;
      };
      // At most the last stun has to run out before he moves on.
      expect(rested(300) - rested(1e9)).toBeLessThanOrEqual(STUN + 2 * STEP);
    });

    it('cannot stop him once he is on his way', () => {
      const steps: BossStep[] = [
        { do: 'back', pose: 'jump', ms: 300 },
        { do: 'leap', attack: 'attack1' },
        { do: 'dive' },
        { do: 'charge', ms: 900, past: 80, atHero: [] },
        { do: 'swing', attack: 'attack3' },
      ];
      for (const step of steps) {
        const brain = script(step);
        for (let i = 0; i < 200 && brain.step?.do !== step.do; i++) brain.update(STEP, OPEN);
        expect(brain.step?.do).toBe(step.do);
        expect(brain.stun(STUN), step.do).toBe(false);
        expect(brain.stunned).toBe(false);
      }
    });

    it.each(IDS)('does not let mashing Space lock %s', (id) => {
      // A quick attack lands about every 440 ms.
      const brain = brainOf(id);
      const see = flying(NEAR);
      let next = 0;
      const started = play(brain, 30_000, (step, elapsed, now) => {
        if (now >= next) {
          next = now + 440;
          brain.stun(STUN);
        }
        return see(step, elapsed);
      });
      const attacks = started.filter(({ step }) =>
        ['swing', 'leap', 'dive', 'charge'].includes(step.do),
      );
      expect(attacks.length).toBeGreaterThanOrEqual(6);
    });
  });

  it('attacks faster at a higher pace, but leaves the same openings', () => {
    const lengths = (pace: number) => {
      const started = play(brainOf('son1', { pace }), 20_000, flying(NEAR));
      const length = (what: BossStep['do']) => {
        const i = started.findIndex(({ step }) => step.do === what);
        return started[i + 1]!.at - started[i]!.at;
      };
      return { warn: length('warn'), rest: length('rest') };
    };
    const [normal, fast] = [lengths(1), lengths(1.25)];
    expect(fast.warn / normal.warn).toBeCloseTo(1 / 1.25, 1);
    expect(fast.rest).toBeCloseTo(normal.rest, 0);
  });

  it('drops what he is doing when interrupted', () => {
    const brain = script({ do: 'charge', ms: 900, past: 80, atHero: [] });
    for (let i = 0; i < 200 && brain.step?.do !== 'charge'; i++) brain.update(STEP, OPEN);
    brain.interrupt([{ do: 'warn', pose: 'attack1', ms: 300 }]);
    expect(names(play(brain, 1000, () => OPEN)).slice(0, 2)).toEqual(['warn', 'rest']);
  });

  describe('Haradhon’s answers', () => {
    const [first, , , last] = BOSSES.haradhon.phases!;

    /** Play an answer, and note at every step whether anything can touch him. */
    const answer = (
      { answer: steps }: BossPhase,
      ms: number,
      see: (step: BossStep | null, elapsed: number) => BossSense,
      random?: () => number,
    ) => {
      const brain = brainOf('haradhon', { random });
      brain.update(STEP, NEAR);
      brain.interrupt(steps);
      const touch: Record<string, boolean> = {};
      const started = play(brain, ms, (step, elapsed) => {
        if (step) touch[step.do] = !brain.untouchable;
        return see(step, elapsed);
      });
      return { started, touch };
    };

    it('hangs out of reach until the shadow is beaten, and is open once he has landed', () => {
      const { started, touch } = answer(first!, 14_000, (step, elapsed) => ({
        ...OPEN,
        guarded: step?.do === 'call' || (step?.do === 'watch' && elapsed < 8000),
        grounded: step?.do === 'land' && elapsed > 700,
      }));
      const steps = names(started).slice(0, 6);
      expect(steps).toEqual(['reel', 'rise', 'call', 'watch', 'land', 'rest']);
      expect(started[4]!.at - started[3]!.at).toBeCloseTo(8000, -2);
      expect(touch).toMatchObject({
        reel: false,
        rise: false,
        call: false,
        watch: false,
        land: false,
      });
      expect(touch.rest).toBe(true);
    });

    it('strikes three times from the dark, and cannot be touched while he is gone', () => {
      const { started, touch } = answer(last!, 12_000, () => NEAR);
      const blow = ['lurk', 'warn', 'swing', 'strike'];
      const expected = ['reel', 'dark', ...blow, ...blow, ...blow, 'light', 'rest'];
      expect(names(started).slice(0, expected.length)).toEqual(expected);
      expect(touch).toMatchObject({ dark: false, lurk: false, warn: true, strike: true });
    });

    it('stays gone in the dark for a random time', () => {
      const gone = (chance: number) => {
        const { started } = answer(
          last!,
          3000,
          () => NEAR,
          () => chance,
        );
        return started[3]!.at - started[2]!.at;
      };
      expect(gone(0)).toBeCloseTo(400, -2);
      expect(gone(0.5)).toBeCloseTo(850, -2);
      expect(gone(1)).toBeCloseTo(1300, -2);
    });
  });

  describe('interrupted by the hero’s combo', () => {
    const swing: BossStep = { do: 'swing', attack: 'attack1' };
    const mark = (ms: number): BossStep => ({ do: 'warn', pose: 'attack1', ms });
    const rest: BossStep = { do: 'rest', ms: 1400 };

    /** Plays `steps` until `ms`, cancels, and returns what he does after that. */
    function cancelAt(ms: number, ...steps: BossStep[]) {
      const brain = script(...steps);
      const before = names(playScript(brain, ms, () => NEAR));
      const cancelled = brain.cancel();
      const after = names(playScript(brain, 5000, () => NEAR));
      return { before, cancelled, after };
    }

    it('drops the swing he warns of and goes straight to his opening', () => {
      const { before, cancelled, after } = cancelAt(300, mark(600), swing, rest);
      expect(before).toEqual(['warn']);
      expect(cancelled).toBe(true);
      expect(after[0]).toBe('rest');
      expect(after).not.toContain('swing');
    });

    it('drops the other swings of the same combo too, also between two of them', () => {
      const combo = [mark(300), swing, mark(300), swing, rest];
      expect(cancelAt(100, ...combo).after[0]).toBe('rest');
      const between = cancelAt(400, ...combo);
      expect(between.before.at(-1)).toBe('strike');
      expect(between).toMatchObject({ cancelled: true });
      expect(between.after[0]).toBe('rest');
    });

    it('gives an opening of 1.3 s if none would follow', () => {
      const brain = script(mark(600), swing, { do: 'float', ms: 1300 });
      playScript(brain, 300, () => NEAR);
      expect(brain.cancel()).toBe(true);
      expect(brain.ahead[0]).toEqual({ do: 'rest', ms: 1300 });
    });

    it.each<[string, BossStep]>([
      ['leap', { do: 'leap', attack: 'attack2' }],
      ['dive', { do: 'dive' }],
      ['charge', { do: 'charge', ms: 1500, past: 80, atHero: [] }],
      ['call for bats', { do: 'summon' }],
    ])('does not cancel a %s, nor the warning of it', (_name, step) => {
      const brain = script(mark(600), step, rest);
      playScript(brain, 300, () => OPEN);
      expect(brain.cancel()).toBe(false);
      playScript(brain, 400, () => ({ ...OPEN, grounded: false }));
      expect(brain.cancel()).toBe(false);
    });

    it('has nothing to cancel in his opening', () => {
      expect(cancelAt(300, rest)).toMatchObject({ cancelled: false });
    });

    it.each(IDS)('%s does not swing again with his next move', (id) => {
      for (const wounded of [false, true]) {
        for (let turn = 0; turn < 12; turn++) {
          const steps = move(id, { ...NEAR, wounded }, turn, true);
          const first = steps.findIndex((step) => step.do === 'swing');
          const upToSwing = first < 0 ? steps : steps.slice(0, first);
          expect(
            upToSwing.some(({ do: what }) => ['leap', 'dive', 'charge', 'float'].includes(what)),
            `${id} turn ${turn}`,
          ).toBe(true);
        }
      }
    });

    it('always gets to attack a hero who cancels every swing he can', () => {
      for (const id of IDS) {
        const brain = brainOf(id);
        const see = flying(NEAR);
        const attacks: number[] = [0];
        let since = 0;
        for (let now = 0; now < 60_000; now += STEP) {
          for (const step of brain.update(STEP, see(brain.step, now - since))) {
            since = now;
            if (['leap', 'dive', 'charge'].includes(step.do)) attacks.push(now);
          }
          if (brain.cancel()) brain.stun(1200);
        }
        const waits = attacks.slice(1).map((at, i) => at - attacks[i]!);
        expect(attacks.length, id).toBeGreaterThan(5);
        expect(Math.max(...waits), id).toBeLessThan(10_000);
      }
    });
  });

  it('is not woken from a long stun by a short one', () => {
    const brain = script({ do: 'warn', pose: 'attack1', ms: 600 });
    brain.update(STEP, NEAR);
    brain.stun(1200);
    brain.stun(250);
    for (let now = 0; now < 1100; now += STEP) brain.update(STEP, NEAR);
    expect(brain.stunned).toBe(true);
  });

  it('only follows a hero who is far away', () => {
    for (const id of IDS) {
      const far: BossSense = { ...OPEN, distance: 700, ahead: 700, grounded: id !== 'son3' };
      const gait = BOSSES[id].hover ? 'float' : 'stalk';
      expect(new Set(names(play(brainOf(id), 20_000, () => far)))).toEqual(new Set([gait]));
    }
  });

  describe('charge', () => {
    const charge: BossStep = {
      do: 'charge',
      ms: 1500,
      past: 80,
      atHero: [{ do: 'swing', attack: 'attack3' }],
    };
    /** Run at 360 px/s towards a hero 300 px away. */
    const run = (more: (elapsed: number) => Partial<BossSense>) =>
      playScript(script(charge, { do: 'rest', ms: 100 }), 4000, (step, elapsed) =>
        step?.do === 'charge'
          ? { ...OPEN, ahead: 300 - 0.36 * elapsed, ...more(elapsed) }
          : { ...OPEN },
      );

    it('swings on reaching the hero', () => {
      const started = run(() => ({}));
      expect(names(started).slice(0, 4)).toEqual(['charge', 'swing', 'strike', 'rest']);
      expect(started[1]!.at - started[0]!.at).toBeLessThan(700);
    });

    it('runs on under a hero who jumped, and stops just behind him', () => {
      const started = run((elapsed) => ({ heroAbove: elapsed > 400 && elapsed < 1000 ? 90 : 0 }));
      expect(names(started).slice(0, 2)).toEqual(['charge', 'rest']);
      const behind = 0.36 * (started[1]!.at - started[0]!.at) - 300;
      expect(behind).toBeGreaterThan(75);
      expect(behind).toBeLessThan(100);
    });

    it('is stunned by a wall, and forgets the rest of the move', () => {
      const brain = script(charge, { do: 'warn', pose: 'attack3', ms: 400 }, charge);
      const started = playScript(brain, 3500, (step, elapsed) =>
        step?.do === 'charge' ? { ...OPEN, end: elapsed > 300 ? 'wall' : null } : OPEN,
      );
      expect(names(started).slice(0, 3)).toEqual(['charge', 'stunned', 'rest']);
      // Long enough for the hero's whole combo (its last hit lands after 2857 ms).
      expect(started[2]!.at - started[1]!.at).toBeGreaterThan(2857);
    });

    it('stops at a drop without a stun', () => {
      const started = run((elapsed) => ({ end: elapsed > 300 ? 'drop' : null }));
      expect(names(started).slice(0, 2)).toEqual(['charge', 'rest']);
    });
  });
});

describe('boss moves', () => {
  const ATTACKS = ['swing', 'leap', 'dive', 'charge'];

  /** Every situation a boss can plan in. */
  const SITUATIONS = [OPEN, NEAR].flatMap((base) =>
    [false, true].flatMap((wounded) =>
      [false, true].flatMap((grounded) =>
        [[], ['attack1' as const]].map((blind) => ({ ...base, wounded, grounded, blind })),
      ),
    ),
  );

  it.each(IDS)('%s warns before every attack', (id) => {
    for (const see of SITUATIONS) {
      for (let turn = 0; turn < 12; turn++) {
        const steps = BOSSES[id].plan(see, turn, false);
        steps.forEach((step, i) => {
          if (!ATTACKS.includes(step.do)) return;
          let before = steps[i - 1];
          // The cut at the end of a leap belongs to the leap's warning.
          if (step.do === 'swing' && before?.do === 'leap') before = steps[i - 2];
          expect(before?.do, `${id} turn ${turn} step ${i}`).toBe('warn');
          expect((before as { ms: number }).ms).toBeGreaterThanOrEqual(280);
        });
        // The first warning of a move gives the hero longer than the ones inside a combo.
        const first = steps.find((step) => step.do === 'warn');
        if (first) expect((first as { ms: number }).ms).toBeGreaterThanOrEqual(450);
      }
    }
  });

  it.each(IDS)('%s leaves an opening for Space, A after every attack', (id) => {
    for (const base of [OPEN, NEAR]) {
      for (const wounded of [false, true]) {
        const started = play(brainOf(id), 60_000, flying({ ...base, wounded }));
        const attacks = started.filter(({ step }) => ATTACKS.includes(step.do));
        expect(attacks.length).toBeGreaterThan(5);
        const openings = started.filter(({ step }) => step.do === 'rest');
        expect(openings.length).toBeGreaterThan(5);
        for (const { step } of openings) {
          expect((step as { ms: number }).ms).toBeGreaterThanOrEqual(1300);
        }
      }
    }
  });

  it('the Youngest leaps every third move up close, and every second one when wounded', () => {
    const leaps = (wounded: boolean) =>
      [0, 1, 2, 3, 4, 5].map((turn) =>
        move('son1', { ...NEAR, wounded }, turn).some((step) => step.do === 'leap'),
      );
    expect(leaps(false)).toEqual([false, false, true, false, false, true]);
    expect(leaps(true)).toEqual([false, true, false, true, false, true]);
  });

  it('the Youngest’s leaping cut sends a shockwave only when he is wounded', () => {
    const cut = (wounded: boolean) => move('son1', { wounded }).find((step) => step.do === 'swing');
    expect(cut(false)).toMatchObject({ wave: undefined });
    expect(cut(true)).toMatchObject({ wave: 'front' });
  });

  it('shows the ghost mark right before a move that sends ghosts, and never otherwise', () => {
    for (const id of IDS) {
      for (const see of SITUATIONS) {
        for (let turn = 0; turn < 6; turn++) {
          const steps = BOSSES[id].plan(see, turn, false);
          steps.forEach((step, i) => {
            if (step.do !== 'warn') return;
            // What he warns of: everything up to the next warning.
            const after = steps.slice(i + 1);
            const next = after.findIndex(({ do: what }) => what === 'warn');
            const attack = next < 0 ? after : after.slice(0, next);
            const sends = attack.some((s) => s.do === 'swing' && s.wave !== undefined);
            expect(Boolean(step.ghosts), `${id} turn ${turn} step ${i}`).toBe(sends);
          });
        }
      }
    }
  });

  it('the Middle Son charges once, or twice when wounded', () => {
    const charges = (wounded: boolean) =>
      move('son2', { wounded }).filter((step) => step.do === 'charge').length;
    expect(charges(false)).toBe(1);
    expect(charges(true)).toBe(2);
  });

  it('springs back before a leap or charge only when the hero is close', () => {
    expect(move('son2', NEAR, 1)[0]).toMatchObject({ do: 'back' });
    expect(move('son2', OPEN, 1)[0]).toMatchObject({ do: 'warn' });
  });

  it('the Eldest dives, and slams both ways when wounded', () => {
    const air = { grounded: false };
    expect(move('son3', air).map((step) => step.do)).toEqual(['warn', 'dive']);
    const slam = move('son3', { ...air, wounded: true });
    expect(slam.map((step) => step.do)).toEqual(['warn', 'dive', 'warn', 'swing']);
    expect(slam[3]).toMatchObject({ wave: 'both' });
  });

  it('the Eldest swipes on taking off only at a hero who stayed close', () => {
    expect(move('son3', OPEN).map((step) => step.do)).toEqual(['float']);
    expect(move('son3', NEAR).map((step) => step.do)).toEqual(['warn', 'swing', 'float']);
  });

  it('Haradhon mixes combos, leaps and charges, and calls bats only when he may', () => {
    const kinds = [0, 1, 2, 3].map((turn) => {
      const steps = move('haradhon', NEAR, turn).map((step) => step.do);
      if (steps.includes('leap')) return 'leap';
      return steps.includes('charge') ? 'charge' : 'combo';
    });
    expect(kinds).toEqual(['combo', 'leap', 'combo', 'charge']);
    const calls = (canSummon: boolean) =>
      [0, 1, 2, 3].some((turn) =>
        move('haradhon', { canSummon }, turn).some((step) => step.do === 'summon'),
      );
    expect(calls(false)).toBe(false);
    expect(calls(true)).toBe(true);
  });

  it('Haradhon puts out the light only when he may, for each attack he is ready to make', () => {
    const inTheDark = (blind: BossSense['blind']) =>
      move('haradhon', { blind }).flatMap((step) => (step.do === 'swing' ? [step.attack] : []));
    const lightsOut = [0, 1, 2, 3].map((turn) => move('haradhon', OPEN, turn)[0]!.do === 'dark');
    expect(lightsOut).toEqual([false, false, false, false]);
    expect(move('haradhon', { blind: ['attack1'] })[0]).toMatchObject({ do: 'dark' });
    expect(inTheDark(['attack1'])).toEqual(['attack1']);
    expect(inTheDark(['attack1', 'attack3'])).toEqual(['attack1', 'attack3']);
  });
});
