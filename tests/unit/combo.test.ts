import { describe, expect, it } from 'vitest';
import { SKILLS } from '@/config/run';
import { ComboChain, type ComboChainStep } from '@/systems/ComboChain';

/**
 * Mirrors the current PLAYER_SPEC.combo in src/content/player.ts.
 * Animation lengths are (swing + recover frames) / frameRate:
 *   quick: 11 / 25 = 440 ms
 *   combo1: 12 / 12 = 1000 ms
 *   combo2: 10 / 15 ≈ 666.667 ms
 *   combo3: 18 / 16 = 1125 ms
 * Hits land on hitFrame / frameRate:
 *   quick: 4 / 25 = 160 ms, combo1: 5 / 12 ≈ 416.667 ms,
 *   combo2: 6 / 15 = 400 ms, combo3: 12 / 16 = 750 ms
 */
const QUICK_MS = 440;
const COMBO1_MS = 1000;
const COMBO2_MS = (10 / 15) * 1000;
const COMBO3_MS = 1125;
const QUICK_HIT = 160;
const COMBO1_HIT = (5 / 12) * 1000;
const COMBO2_HIT = 400;
const COMBO3_HIT = 750;

const STEPS: ComboChainStep[] = [
  { key: 'space', animationMs: QUICK_MS, hitMs: QUICK_HIT, windowStartMs: 200, windowEndMs: 500 },
  { key: 'a', animationMs: COMBO1_MS, hitMs: COMBO1_HIT, windowStartMs: 500, windowEndMs: 900 },
  { key: 's', animationMs: COMBO2_MS, hitMs: COMBO2_HIT, windowStartMs: 900, windowEndMs: 1500 },
  { key: 'd', animationMs: COMBO3_MS, hitMs: COMBO3_HIT, windowStartMs: 0, windowEndMs: 0 },
];

const NONE = { hitSteps: [], startedSteps: [], ended: false };

function chain(): ComboChain {
  return new ComboChain(STEPS);
}

/** Step the chain at 60 fps up to `to`, pressing keys on the way; returns hits landed. */
function play(c: ComboChain, to: number, presses: [ComboChainStep['key'], number][]): number[] {
  const hits: number[] = [];
  const queue = [...presses];
  for (let t = 0; t <= to; t += 1000 / 60) {
    hits.push(...c.update(t).hitSteps);
    while (queue[0] && queue[0][1] <= t) c.press(queue.shift()![0], t);
  }
  return hits;
}

describe('ComboChain windows and queued attacks', () => {
  it('starts the quick attack and opens the A window 0.2–0.5 s after Space', () => {
    const c = chain();
    expect(c.press('space', 0)).toEqual({ result: 'started', startedStep: 0 });
    expect(c.attacking).toBe(true);
    expect(c.playingStep).toBe(0);
    expect(c.inWindow).toBe(false);

    expect(c.update(QUICK_HIT)).toEqual({ hitSteps: [0], startedSteps: [], ended: false });
    expect(c.update(199.99)).toEqual(NONE);
    expect(c.inWindow).toBe(false);

    expect(c.update(200)).toEqual(NONE);
    expect(c.inWindow).toBe(true);
    expect(c.attacking).toBe(true); // quick animation is still playing
    expect(c.playingStep).toBe(0);
    expect(c.remainingWindowMs(200)).toBe(300);
    expect(c.remainingWindowMs(500)).toBe(0);

    // A pressed inside the window queues combo 1; quick animation keeps playing.
    expect(c.press('a', 300)).toEqual({ result: 'advanced', startedStep: null });
    expect(c.step).toBe(1); // logical chain step
    expect(c.playingStep).toBe(0); // still the quick animation
  });

  it('lands each hit once on its impact frame while queued A waits for the quick animation', () => {
    const c = chain();
    c.press('space', 0);
    expect(c.update(159.99)).toEqual(NONE);
    expect(c.update(160)).toEqual({ hitSteps: [0], startedSteps: [], ended: false });
    c.update(300);
    expect(c.press('a', 300)).toEqual({ result: 'advanced', startedStep: null });

    expect(c.update(439.99)).toEqual(NONE);
    expect(c.update(440)).toEqual({ hitSteps: [], startedSteps: [1], ended: false });
    expect(c.attacking).toBe(true);
    expect(c.playingStep).toBe(1);

    expect(c.update(440 + COMBO1_HIT - 0.01)).toEqual(NONE);
    expect(c.update(440 + COMBO1_HIT)).toEqual({ hitSteps: [1], startedSteps: [], ended: false });
    expect(c.update(1439.99)).toEqual(NONE);
    expect(c.update(1440)).toEqual({ hitSteps: [], startedSteps: [], ended: true });
    expect(c.active).toBe(false);
  });

  it('queues the full chain and lands every hit on its own impact frame, in order', () => {
    const c = chain();
    expect(c.press('space', 0)).toEqual({ result: 'started', startedStep: 0 });

    // A window 200–500 after Space; press A at 300 → queued.
    c.update(300);
    expect(c.press('a', 300)).toEqual({ result: 'advanced', startedStep: null });

    // Quick ends at 440, queued A starts (440–1440) and lands at ~856.667.
    expect(c.update(440)).toEqual({ hitSteps: [], startedSteps: [1], ended: false });

    // S window measured from A press at 300 → 800–1200; press S at 1000 → queued.
    expect(c.update(1000)).toEqual({ hitSteps: [1], startedSteps: [], ended: false });
    expect(c.press('s', 1000)).toEqual({ result: 'advanced', startedStep: null });

    // A ends at 1440, queued S starts (1440–2106.667) and lands at 1840.
    expect(c.update(1600)).toEqual({ hitSteps: [], startedSteps: [2], ended: false });
    expect(c.update(1440 + COMBO2_HIT)).toEqual({ hitSteps: [2], startedSteps: [], ended: false });

    // D window measured from S press at 1000 → 1900–2500; press D at 2000 → queued.
    c.update(2000);
    expect(c.inWindow).toBe(true);
    expect(c.press('d', 2000)).toEqual({ result: 'advanced', startedStep: null });

    const sEnd = 1440 + COMBO2_MS;
    expect(c.update(sEnd)).toEqual({ hitSteps: [], startedSteps: [3], ended: false });
    expect(c.update(sEnd + COMBO3_HIT)).toEqual({ hitSteps: [3], startedSteps: [], ended: false });

    const dEnd = sEnd + COMBO3_MS;
    expect(c.update(dEnd - 0.01)).toEqual(NONE);
    expect(c.update(dEnd)).toEqual({ hitSteps: [], startedSteps: [], ended: true });
    expect(c.active).toBe(false);
  });

  it('a long frame still reports the hit before the next attack starts', () => {
    const c = chain();
    c.press('space', 0);
    c.press('a', 300);
    expect(c.update(900)).toEqual({ hitSteps: [0, 1], startedSteps: [1], ended: false });
  });

  it('keeps windows fixed to key press times even while animations are queued', () => {
    const c = chain();
    c.press('space', 0);
    c.update(300);
    c.press('a', 300);

    // S window = A press 300 + 500–900 → 800–1200, while A animation runs 440–1440.
    c.update(799.99);
    expect(c.inWindow).toBe(false);
    c.update(800);
    expect(c.inWindow).toBe(true);
    expect(c.playingStep).toBe(1);
    expect(c.remainingWindowMs(800)).toBe(400);

    expect(c.press('s', 1000)).toEqual({ result: 'advanced', startedStep: null });
    expect(c.playingStep).toBe(1);

    // D window = S press 1000 + 900–1500 → 1900–2500, while S plays 1440–2106.667.
    c.update(1900);
    expect(c.inWindow).toBe(true);
    expect(c.remainingWindowMs(1900)).toBe(600);
    expect(c.press('d', 2000)).toEqual({ result: 'advanced', startedStep: null });
  });

  it('starts an immediately pressed next step when the previous animation already finished', () => {
    const shortSteps: ComboChainStep[] = [
      { key: 'space', animationMs: 100, hitMs: 50, windowStartMs: 200, windowEndMs: 400 },
      { key: 'a', animationMs: 100, hitMs: 50, windowStartMs: 0, windowEndMs: 0 },
    ];
    const c = new ComboChain(shortSteps);
    expect(c.press('space', 0)).toEqual({ result: 'started', startedStep: 0 });
    expect(c.update(100)).toEqual({ hitSteps: [0], startedSteps: [], ended: false });
    expect(c.attacking).toBe(false);
    expect(c.inWindow).toBe(false);

    c.update(199);
    expect(c.inWindow).toBe(false);
    c.update(200);
    expect(c.inWindow).toBe(true);

    expect(c.press('a', 250)).toEqual({ result: 'advanced', startedStep: 1 });
    expect(c.playingStep).toBe(1);
    expect(c.update(350)).toEqual({ hitSteps: [1], startedSteps: [], ended: true });
  });

  it('remainingWindowMs matches the open window interval', () => {
    const c = chain();
    c.press('space', 0);
    expect(c.remainingWindowMs(100)).toBe(0); // window not open yet
    c.update(250);
    expect(c.inWindow).toBe(true);
    expect(c.remainingWindowMs(250)).toBe(250);
    expect(c.remainingWindowMs(499)).toBe(1);
    c.update(501);
    expect(c.inWindow).toBe(false);
    expect(c.remainingWindowMs(501)).toBe(0);
  });
});

describe('ComboChain invalid combo presses (cancel chain, play out last valid combo)', () => {
  it('pressing A before its window cancels the chain; quick plays out and later A is ignored', () => {
    const c = chain();
    expect(c.press('space', 0)).toEqual({ result: 'started', startedStep: 0 });
    c.update(100);
    expect(c.press('a', 100)).toEqual({ result: 'cancelled', startedStep: null });
    expect(c.cancelled).toBe(true);
    expect(c.inWindow).toBe(false);
    expect(c.remainingWindowMs(300)).toBe(0);

    // A pressed inside the old window later must not activate the combo.
    expect(c.update(300)).toEqual({ hitSteps: [0], startedSteps: [], ended: false });
    expect(c.inWindow).toBe(false);
    expect(c.press('a', 300)).toEqual({ result: 'ignored', startedStep: null });
    expect(c.step).toBe(0);
    expect(c.playingStep).toBe(0);

    // Quick attack landed its hit and finishes normally; no A animation starts.
    expect(c.update(439.99)).toEqual(NONE);
    expect(c.update(440)).toEqual({ hitSteps: [], startedSteps: [], ended: true });
    expect(c.active).toBe(false);
  });

  it('a wrong button (S during the A window) cancels the chain; quick still hits', () => {
    const c = chain();
    c.press('space', 0);
    expect(c.update(300).hitSteps).toEqual([0]);
    expect(c.inWindow).toBe(true);
    expect(c.press('s', 300)).toEqual({ result: 'cancelled', startedStep: null });
    expect(c.cancelled).toBe(true);
    expect(c.inWindow).toBe(false);
    expect(c.press('a', 350)).toEqual({ result: 'ignored', startedStep: null });
    expect(c.update(440)).toEqual({ hitSteps: [], startedSteps: [], ended: true });
  });

  it('an invalid press after valid queued attacks cancels further combo but plays out and hits the valid queue', () => {
    const c = chain();
    c.press('space', 0);
    c.update(300);
    expect(c.press('a', 300)).toEqual({ result: 'advanced', startedStep: null });
    expect(c.update(440)).toEqual({ hitSteps: [], startedSteps: [1], ended: false });

    // S is outside its 800–1200 window here → chain canceled, queued A still plays.
    expect(c.press('s', 500)).toEqual({ result: 'cancelled', startedStep: null });
    expect(c.cancelled).toBe(true);
    expect(c.playingStep).toBe(1);
    expect(c.press('s', 1000)).toEqual({ result: 'ignored', startedStep: null });

    expect(c.update(1439.99)).toEqual({ hitSteps: [1], startedSteps: [], ended: false });
    expect(c.update(1440)).toEqual({ hitSteps: [], startedSteps: [], ended: true });
    expect(c.active).toBe(false);
  });

  it('a new Space clears the canceled flag, and A works again', () => {
    const c = chain();
    c.press('space', 0);
    c.update(100);
    expect(c.press('a', 100)).toEqual({ result: 'cancelled', startedStep: null });
    expect(c.cancelled).toBe(true);

    expect(c.press('space', 150)).toEqual({ result: 'queued', startedStep: null });
    expect(c.cancelled).toBe(false);
    c.update(400); // A window counts from the second Space: 350–650
    expect(c.press('a', 400)).toEqual({ result: 'advanced', startedStep: null });
    expect(c.queuedCount).toBe(2);
  });
});

describe('ComboChain Space and cancellation', () => {
  it('Space during a quick attack queues one more instead of restarting', () => {
    const c = chain();
    c.press('space', 0);
    c.update(100);
    expect(c.press('space', 100)).toEqual({ result: 'queued', startedStep: null });
    expect(c.deadline).toBe(QUICK_MS); // the first swing is untouched
    c.update(300);
    expect(c.press('space', 300)).toEqual({ result: 'queued', startedStep: null });
    expect(c.queuedCount).toBe(1);

    expect(c.update(440)).toEqual({ hitSteps: [], startedSteps: [0], ended: false });
    expect(c.update(440 + QUICK_HIT)).toEqual({ hitSteps: [0], startedSteps: [], ended: false });
    expect(c.update(880)).toEqual({ hitSteps: [], startedSteps: [], ended: true });
  });

  it('Space replaces an A still queued behind a quick attack', () => {
    const c = chain();
    c.press('space', 0);
    c.update(300);
    c.press('a', 300);
    expect(c.press('space', 350)).toEqual({ result: 'queued', startedStep: null });
    expect(c.step).toBe(0);
    expect(c.queuedCount).toBe(1);
    expect(c.update(440)).toEqual({ hitSteps: [], startedSteps: [0], ended: false });
  });

  it.each([100, 150, 250, 400])('mashing Space every %i ms lands one hit per swing', (gap) => {
    const presses = Array.from({ length: Math.ceil(3000 / gap) }, (_, i): ['space', number] => [
      'space',
      i * gap,
    ]);
    // Swings start every 440 ms and land 160 ms in: 7 impacts by 3 s.
    expect(play(chain(), 3000, presses)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it('cancel before the impact (hurt, dash, death) stops the hit', () => {
    const c = chain();
    c.press('space', 0);
    c.update(QUICK_HIT - 1);
    c.cancel();
    expect(c.update(QUICK_HIT)).toEqual(NONE);
    expect(c.update(QUICK_MS)).toEqual(NONE);
  });

  it('cancel clears the active animation and queued attacks, so no hit lands', () => {
    const c = chain();
    c.press('space', 0);
    c.update(300);
    c.press('a', 300);
    c.cancel();
    expect(c.active).toBe(false);
    expect(c.attacking).toBe(false);
    expect(c.inWindow).toBe(false);
    expect(c.playingStep).toBe(-1);
    expect(c.cancelled).toBe(false);

    expect(c.update(440)).toEqual(NONE);
    expect(c.update(1440)).toEqual(NONE);
    expect(c.press('a', 300)).toEqual({ result: 'ignored', startedStep: null });
  });

  it('cancel during a combo window breaks the chain; a fresh chain can start after', () => {
    const c = chain();
    c.press('space', 0);
    c.update(300);
    expect(c.inWindow).toBe(true);
    c.cancel();
    expect(c.active).toBe(false);
    expect(c.inWindow).toBe(false);
    expect(c.update(320)).toEqual(NONE);

    expect(c.press('space', 350)).toEqual({ result: 'started', startedStep: 0 });
    expect(c.deadline).toBe(350 + QUICK_MS);
  });

  it('Space interrupts A, S and D at once; a hit that has not landed is lost', () => {
    const c = chain();
    c.press('space', 0);
    c.update(300);
    c.press('a', 300);
    c.update(440); // A animation starts
    c.update(500);
    expect(c.playingStep).toBe(1);

    const restartAt = 600; // before A lands at ~856.667
    expect(c.press('space', restartAt)).toEqual({ result: 'started', startedStep: 0 });
    expect(c.step).toBe(0);
    expect(c.playingStep).toBe(0);
    expect(c.deadline).toBe(restartAt + QUICK_MS);
    expect(c.update(restartAt + QUICK_HIT)).toEqual({
      hitSteps: [0],
      startedSteps: [],
      ended: false,
    });
    expect(c.update(900)).toEqual(NONE);
  });
});

describe('ComboChain cancelToMove', () => {
  it('drops the attack, the queue and a hit that has not landed', () => {
    const c = chain();
    c.press('space', 0);
    c.update(300);
    c.press('a', 300);
    c.update(500); // A is playing and lands at ~856.667
    c.cancelToMove();
    expect(c.attacking).toBe(false);
    expect(c.active).toBe(false);
    expect(c.update(1440)).toEqual(NONE);
    // Only a cancelled quick attack makes the next Space wait.
    expect(c.press('space', 1441)).toEqual({ result: 'started', startedStep: 0 });
  });

  it('a quick attack after a cancelled one waits for its end, leaving the hero free to move', () => {
    const c = chain();
    c.press('space', 0);
    expect(c.update(170).hitSteps).toEqual([0]);
    c.cancelToMove();
    expect(c.press('space', 200)).toEqual({ result: 'queued', startedStep: null });
    expect(c.press('space', 250)).toEqual({ result: 'queued', startedStep: null });
    expect(c.attacking).toBe(false);
    expect(c.update(439)).toEqual(NONE);
    expect(c.update(440)).toEqual({ hitSteps: [], startedSteps: [0], ended: false });
    expect(c.attacking).toBe(true);
    expect(c.update(600)).toEqual({ hitSteps: [0], startedSteps: [], ended: false });
  });

  it('A pressed while the quick attack waits stays queued behind it', () => {
    const c = chain();
    c.press('space', 0);
    c.update(100);
    c.cancelToMove();
    c.press('space', 110); // A window 310–610
    c.update(350);
    expect(c.press('a', 350)).toEqual({ result: 'advanced', startedStep: null });
    expect(c.update(440).startedSteps).toEqual([0]);
    expect(c.update(880)).toEqual({ hitSteps: [0], startedSteps: [1], ended: false });
  });

  it('hurt, dash or death also drops a waiting quick attack', () => {
    const c = chain();
    c.press('space', 0);
    c.update(100);
    c.cancelToMove();
    c.press('space', 200);
    c.cancel();
    expect(c.update(440)).toEqual(NONE);
  });
});

describe('ComboChain rate', () => {
  it('shortens the swing and the wait for its hit, but not the window', () => {
    const c = chain();
    c.rate = 2;
    c.press('space', 0);
    expect(c.update(79)).toEqual(NONE);
    expect(c.update(80).hitSteps).toEqual([0]);
    expect(c.deadline).toBe(220);
    c.update(221);
    expect(c.attacking).toBe(false);
    expect(c.inWindow).toBe(true);
    c.update(500);
    expect(c.inWindow).toBe(true);
    c.update(501);
    expect(c.inWindow).toBe(false);
  });

  it('lands the whole combo sooner, with the keys pressed at the same times', () => {
    const keys: Record<number, ComboChainStep['key']> = {
      0: 'space',
      300: 'a',
      900: 's',
      1900: 'd',
    };
    const landsAt = (rate: number) => {
      const c = chain();
      c.rate = rate;
      const times: number[] = [];
      for (let t = 0; t < 3000; t++) {
        if (keys[t]) c.press(keys[t], t);
        if (c.update(t).hitSteps.length > 0) times.push(t);
      }
      return times;
    };
    expect(landsAt(1)).toEqual([160, 857, 1840, 2857]);
    expect(landsAt(1.25)).toEqual([128, 686, 1472, 2500]);
  });

  it('leaves the quick attack slower than the time in which an enemy takes no second hit', () => {
    expect(QUICK_HIT / Math.max(...SKILLS.attackSpeed.levels)).toBeGreaterThan(120); // Enemy.hit
  });
});

describe('ComboChain isComing', () => {
  it('is true for A from its key press until its hit, and only then', () => {
    const c = chain();
    c.press('space', 0);
    c.update(250);
    expect(c.isComing(1)).toBe(false);
    c.press('a', 250);
    expect(c.isComing(1)).toBe(true); // queued behind the quick attack
    c.update(QUICK_MS + COMBO1_HIT - 10);
    expect(c.isComing(1)).toBe(true); // swinging
    c.update(QUICK_MS + COMBO1_HIT + 10);
    expect(c.isComing(1)).toBe(false);
  });

  it('is over when A is dropped, or waits behind another quick attack', () => {
    const c = chain();
    c.press('space', 0);
    c.update(250);
    c.press('a', 250);
    c.press('space', 260); // replaces A
    expect(c.isComing(1)).toBe(false);
    c.update(470);
    c.press('a', 470);
    expect(c.isComing(1)).toBe(true);
    c.cancelToMove();
    expect(c.isComing(1)).toBe(false);
  });
});
