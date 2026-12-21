import { describe, expect, it } from 'vitest';
import { ComboChain, type ComboChainStep } from '@/systems/ComboChain';

/**
 * Mirrors the current PLAYER_SPEC.combo in src/content/player.ts.
 * Animation lengths are (swing + recover frames) / frameRate:
 *   quick: 11 / 25 = 440 ms
 *   combo1: 12 / 12 = 1000 ms
 *   combo2: 10 / 15 ≈ 666.667 ms
 *   combo3: 18 / 16 = 1125 ms
 */
const QUICK_MS = 440;
const COMBO1_MS = 1000;
const COMBO2_MS = (10 / 15) * 1000;
const COMBO3_MS = 1125;

const STEPS: ComboChainStep[] = [
  { key: 'space', animationMs: QUICK_MS, windowStartMs: 200, windowEndMs: 500 },
  { key: 'a', animationMs: COMBO1_MS, windowStartMs: 500, windowEndMs: 900 },
  { key: 's', animationMs: COMBO2_MS, windowStartMs: 900, windowEndMs: 1500 },
  { key: 'd', animationMs: COMBO3_MS, windowStartMs: 0, windowEndMs: 0 },
];

const NONE = { hitSteps: [], startedSteps: [], ended: false };

function chain(): ComboChain {
  return new ComboChain(STEPS);
}

describe('ComboChain windows and queued attacks', () => {
  it('starts the quick attack and opens the A window 0.2–0.5 s after Space', () => {
    const c = chain();
    expect(c.press('space', 0)).toEqual({ result: 'started', startedStep: 0 });
    expect(c.attacking).toBe(true);
    expect(c.playingStep).toBe(0);
    expect(c.inWindow).toBe(false);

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

  it('queues A and registers the quick hit at the quick animation end, then plays and hits combo 1', () => {
    const c = chain();
    c.press('space', 0);
    c.update(300);
    expect(c.press('a', 300)).toEqual({ result: 'advanced', startedStep: null });

    expect(c.update(439.99)).toEqual(NONE);
    expect(c.update(440)).toEqual({ hitSteps: [0], startedSteps: [1], ended: false });
    expect(c.attacking).toBe(true);
    expect(c.playingStep).toBe(1);

    expect(c.update(1439.99)).toEqual(NONE);
    expect(c.update(1440)).toEqual({ hitSteps: [1], startedSteps: [], ended: true });
    expect(c.active).toBe(false);
  });

  it('queues the full chain and registers every hit at its own animation end, in order', () => {
    const c = chain();
    expect(c.press('space', 0)).toEqual({ result: 'started', startedStep: 0 });

    // A window 200–500 after Space; press A at 300 → queued.
    c.update(300);
    expect(c.press('a', 300)).toEqual({ result: 'advanced', startedStep: null });

    // Quick ends at 440 → quick hit, queued A starts (440–1440).
    expect(c.update(440)).toEqual({ hitSteps: [0], startedSteps: [1], ended: false });

    // S window measured from A press at 300 → 800–1200; press S at 1000 → queued.
    c.update(1000);
    expect(c.press('s', 1000)).toEqual({ result: 'advanced', startedStep: null });

    // A ends at 1440 → hit, queued S starts (1440–2106.667).
    expect(c.update(1600)).toEqual({ hitSteps: [1], startedSteps: [2], ended: false });

    // D window measured from S press at 1000 → 1900–2500; press D at 2000 → queued.
    c.update(2000);
    expect(c.inWindow).toBe(true);
    expect(c.press('d', 2000)).toEqual({ result: 'advanced', startedStep: null });

    const sEnd = 1440 + COMBO2_MS;
    expect(c.update(sEnd)).toEqual({ hitSteps: [2], startedSteps: [3], ended: false });

    const dEnd = sEnd + COMBO3_MS;
    expect(c.update(dEnd - 0.01)).toEqual(NONE);
    expect(c.update(dEnd)).toEqual({ hitSteps: [3], startedSteps: [], ended: true });
    expect(c.active).toBe(false);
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
      { key: 'space', animationMs: 100, windowStartMs: 200, windowEndMs: 400 },
      { key: 'a', animationMs: 100, windowStartMs: 0, windowEndMs: 0 },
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
    c.update(300);
    expect(c.inWindow).toBe(false);
    expect(c.press('a', 300)).toEqual({ result: 'ignored', startedStep: null });
    expect(c.step).toBe(0);
    expect(c.playingStep).toBe(0);

    // Quick attack finishes normally and lands its hit; no A animation starts.
    expect(c.update(439.99)).toEqual(NONE);
    expect(c.update(440)).toEqual({ hitSteps: [0], startedSteps: [], ended: true });
    expect(c.active).toBe(false);
  });

  it('a wrong button (S during the A window) cancels the chain; quick still hits', () => {
    const c = chain();
    c.press('space', 0);
    c.update(300);
    expect(c.inWindow).toBe(true);
    expect(c.press('s', 300)).toEqual({ result: 'cancelled', startedStep: null });
    expect(c.cancelled).toBe(true);
    expect(c.inWindow).toBe(false);
    expect(c.press('a', 350)).toEqual({ result: 'ignored', startedStep: null });
    expect(c.update(440)).toEqual({ hitSteps: [0], startedSteps: [], ended: true });
  });

  it('an invalid press after valid queued attacks cancels further combo but plays out and hits the valid queue', () => {
    const c = chain();
    c.press('space', 0);
    c.update(300);
    expect(c.press('a', 300)).toEqual({ result: 'advanced', startedStep: null });
    expect(c.update(440)).toEqual({ hitSteps: [0], startedSteps: [1], ended: false });

    // S is outside its 800–1200 window here → chain canceled, queued A still plays.
    expect(c.press('s', 500)).toEqual({ result: 'cancelled', startedStep: null });
    expect(c.cancelled).toBe(true);
    expect(c.playingStep).toBe(1);
    expect(c.press('s', 1000)).toEqual({ result: 'ignored', startedStep: null });

    expect(c.update(1439.99)).toEqual(NONE);
    expect(c.update(1440)).toEqual({ hitSteps: [1], startedSteps: [], ended: true });
    expect(c.active).toBe(false);
  });

  it('canceled flag clears when a fresh Space quick attack starts', () => {
    const c = chain();
    c.press('space', 0);
    c.update(100);
    expect(c.press('a', 100)).toEqual({ result: 'cancelled', startedStep: null });
    expect(c.cancelled).toBe(true);

    expect(c.press('space', 150)).toEqual({ result: 'started', startedStep: 0 });
    expect(c.cancelled).toBe(false);
    expect(c.playingStep).toBe(0);
    expect(c.update(150 + QUICK_MS)).toEqual({ hitSteps: [0], startedSteps: [], ended: false });
  });
});

describe('ComboChain Space and cancellation', () => {
  it('Space is always available: it breaks the chain, clears queued attacks, and restarts quick attack', () => {
    const c = chain();
    c.press('space', 0);
    c.update(300);
    c.press('a', 300); // queued

    const restartAt = 350;
    expect(c.press('space', restartAt)).toEqual({ result: 'started', startedStep: 0 });
    expect(c.step).toBe(0);
    expect(c.playingStep).toBe(0);
    expect(c.attacking).toBe(true);
    expect(c.inWindow).toBe(false);
    expect(c.cancelled).toBe(false);

    // Fresh quick animation runs 350–790; previous quick/A are gone.
    expect(c.update(789.99)).toEqual(NONE);
    expect(c.update(790)).toEqual({ hitSteps: [0], startedSteps: [], ended: false });
    expect(c.update(850.01)).toEqual({ hitSteps: [], startedSteps: [], ended: true });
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

  it('Space during any chain animation interrupts and clears queued attacks', () => {
    const c = chain();
    c.press('space', 0);
    c.update(300);
    c.press('a', 300);
    c.update(440); // A animation starts
    c.update(500);
    expect(c.playingStep).toBe(1);

    const restartAt = 600;
    expect(c.press('space', restartAt)).toEqual({ result: 'started', startedStep: 0 });
    expect(c.step).toBe(0);
    expect(c.playingStep).toBe(0);
    expect(c.deadline).toBe(restartAt + QUICK_MS);
    expect(c.update(restartAt + QUICK_MS - 0.01)).toEqual(NONE);
    expect(c.update(restartAt + QUICK_MS)).toEqual({
      hitSteps: [0],
      startedSteps: [],
      ended: false,
    });
  });
});
