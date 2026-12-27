import type { ComboKey } from '@/systems/InputManager';

/**
 * Timing for one step of the hero's attack chain.
 *
 * Windows are fixed intervals relative to the key press that starts the step,
 * independent of how long the attack animation runs:
 *
 *   Space             quick attack → A accepted 0.2–0.5 s after Space
 *   Space → A         combo 1      → S accepted 0.5–0.9 s after A
 *   Space → A → S     combo 2      → D accepted 0.9–1.5 s after S
 *   Space → A → S → D combo 3      → chain ends
 *
 * Pressing the next key inside its window queues that attack behind the one
 * currently animating; queued attacks play in order, each landing its hit on
 * its own impact frame.
 */
export interface ComboChainStep {
  key: ComboKey;
  /** Duration of this step's attack animation in ms. */
  animationMs: number;
  /** The hit lands this many ms after the animation starts (before it ends). */
  hitMs: number;
  /** Window opens this many ms after this step's key press. */
  windowStartMs: number;
  /** Window closes this many ms after this step's key press (inclusive). */
  windowEndMs: number;
}

export type ComboPhase = 'idle' | 'attack';
export type ComboPressResult = 'started' | 'queued' | 'advanced' | 'ignored' | 'cancelled';

export interface ComboPressOutcome {
  result: ComboPressResult;
  /** Animation step that started immediately from this press, or null if queued/ignored. */
  startedStep: number | null;
}

export interface ComboUpdate {
  /** Animation steps that reached their impact frame on this update (hits land now), in order. */
  hitSteps: number[];
  /** Queued animation steps that started playing on this update, in order. */
  startedSteps: number[];
  /** True when the chain ended (all animations done and the last window is closed). */
  ended: boolean;
}

interface ActiveAnimation {
  step: number;
  hitsAt: number;
  /** True once the hit was reported, so each attack lands exactly once. */
  landed: boolean;
  endsAt: number;
}

/**
 * The pure timing/state part of the hero's attack chain.
 *
 * The logical input chain tracks the latest step and its fixed window; pressing
 * the expected next key inside the window advances the logical chain immediately
 * and queues that attack animation behind the currently playing one. Pressing
 * any other combo key (A/S/D) when it is not valid for the open window sets the
 * `cancelled` flag: no further combo presses are accepted for this chain, but
 * already-active and queued valid attacks still play out and land their hits.
 * Attack animations play in order and each reports its hit once, on impact.
 * Animations, movement and hitboxes stay in the Hero; this class is
 * Phaser-free and unit-tested.
 */
export class ComboChain {
  /** Attacks play this many times as fast. The windows stay: they count from the key press. */
  rate = 1;

  private inputStep = -1;
  private inputStepStartedAt = 0;
  private activeAnim: ActiveAnimation | null = null;
  private pending: number[] = [];
  private now = 0;
  /** True after an invalid A/S/D press: chain cannot advance further, only play out. */
  private cancelledFlag = false;
  /** After `cancelToMove`: a quick attack pressed before this time waits for it. */
  private readyAt = 0;

  constructor(private readonly steps: readonly ComboChainStep[]) {}

  /** Latest logical input step, or -1 when idle. */
  get step(): number {
    return this.inputStep;
  }

  /** Step of the attack animation currently playing, or -1 when none. */
  get playingStep(): number {
    return this.activeAnim?.step ?? -1;
  }

  /** True while an attack animation is still playing. */
  get attacking(): boolean {
    return this.activeAnim !== null && this.now < this.activeAnim.endsAt;
  }

  /** True while the latest logical step's next-key window is open. */
  get inWindow(): boolean {
    return this.isWindowOpen(this.now);
  }

  /** True when an invalid combo-key press canceled further chaining for this run. */
  get cancelled(): boolean {
    return this.cancelledFlag;
  }

  get active(): boolean {
    return this.inputStep >= 0 || this.activeAnim !== null || this.pending.length > 0;
  }

  get currentPhase(): ComboPhase {
    return this.active ? 'attack' : 'idle';
  }

  /** Absolute time when the current playing animation ends (0 when none). */
  get deadline(): number {
    return this.activeAnim?.endsAt ?? 0;
  }

  /** Number of queued attacks waiting behind the active animation (for tests/debug). */
  get queuedCount(): number {
    return this.pending.length;
  }

  /** True from the moment `step` is the next attack to play until its hit lands. */
  isComing(step: number): boolean {
    if (this.activeAnim?.step === step) return !this.activeAnim.landed;
    return this.pending[0] === step;
  }

  /**
   * Process a key press at `time`.
   *
   * The quick-attack key (Space) is always available and always begins a fresh
   * chain: it clears queued attacks and the canceled flag, and the next window
   * counts from this press. While a quick attack is playing, that attack
   * finishes and one more is queued behind it, so mashing never throws a swing
   * away. Otherwise the quick attack starts at once, interrupting A, S or D.
   *
   * For A/S/D: the expected next key is accepted only when `time` is inside the
   * current logical step's window; it queues behind the playing animation (or
   * starts immediately if no animation is playing). Any other A/S/D press while
   * a chain is active is invalid and sets the canceled flag — the chain can no
   * longer advance, but active/queued valid animations still play out.
   */
  press(key: ComboKey, time: number): ComboPressOutcome {
    this.now = time;

    const firstKey = this.steps[0]?.key;
    if (firstKey && key === firstKey) {
      const playingQuick = this.activeAnim?.step === 0 ? this.activeAnim : null;
      const readyAt = this.readyAt;
      if (this.inputStep >= 0 || this.activeAnim || this.pending.length > 0 || this.cancelledFlag) {
        this.cancel();
      }
      this.inputStep = 0;
      this.inputStepStartedAt = time;
      if (playingQuick || time < readyAt) {
        this.activeAnim = playingQuick;
        this.readyAt = readyAt;
        this.pending = [0];
        return { result: 'queued', startedStep: null };
      }
      this.startAnimation(0, time);
      return { result: 'started', startedStep: 0 };
    }

    if (this.inputStep < 0) return { result: 'ignored', startedStep: null };
    if (this.cancelledFlag) return { result: 'ignored', startedStep: null };

    const nextIndex = this.inputStep + 1;
    const next = this.steps[nextIndex];
    const valid = next !== undefined && key === next.key && this.isWindowOpen(time);
    if (!valid) {
      this.cancelledFlag = true;
      return { result: 'cancelled', startedStep: null };
    }

    this.inputStep = nextIndex;
    this.inputStepStartedAt = time;
    if (!this.activeAnim && this.pending.length === 0) {
      this.startAnimation(nextIndex, time);
      return { result: 'advanced', startedStep: nextIndex };
    }

    this.pending.push(nextIndex);
    return { result: 'advanced', startedStep: null };
  }

  /**
   * Advance animations to `time`: report the hit of every animation that has
   * reached its impact, start queued attacks immediately after the previous
   * animation's end, and end the chain once all animations are done and the
   * latest window is closed.
   */
  update(time: number): ComboUpdate {
    this.now = time;
    const hitSteps: number[] = [];
    const startedSteps: number[] = [];

    if (this.inputStep < 0 && !this.activeAnim && this.pending.length === 0) {
      return { hitSteps, startedSteps, ended: false };
    }

    // A quick attack that waited out a move cancel.
    if (!this.activeAnim && time >= this.readyAt) {
      const waiting = this.pending.shift();
      if (waiting !== undefined) {
        this.startAnimation(waiting, this.readyAt);
        startedSteps.push(waiting);
      }
    }

    while (this.activeAnim) {
      const current = this.activeAnim;
      if (!current.landed && time >= current.hitsAt) {
        current.landed = true;
        hitSteps.push(current.step);
      }
      if (time < current.endsAt) break;
      const base = current.endsAt;
      const next = this.pending.shift();
      if (next === undefined) {
        this.activeAnim = null;
      } else {
        this.startAnimation(next, base);
        startedSteps.push(next);
      }
    }

    if (!this.activeAnim && this.pending.length === 0) {
      if (this.cancelledFlag) {
        this.cancel();
        return { hitSteps, startedSteps, ended: true };
      }
      const current = this.inputStep >= 0 ? this.steps[this.inputStep] : undefined;
      const hasNext = this.inputStep >= 0 && this.inputStep + 1 < this.steps.length;
      const windowClosed =
        !hasNext || !current || time > this.inputStepStartedAt + current.windowEndMs;
      if (windowClosed) {
        this.cancel();
        return { hitSteps, startedSteps, ended: true };
      }
    }

    return { hitSteps, startedSteps, ended: false };
  }

  /** Remaining ms in the open combo window at `time`, or 0 when closed. */
  remainingWindowMs(time: number): number {
    if (!this.isWindowOpen(time)) return 0;
    const step = this.steps[this.inputStep];
    if (!step) return 0;
    return Math.max(0, this.inputStepStartedAt + step.windowEndMs - time);
  }

  /** Cancel immediately (hit taken, dash, death, or chain finished). */
  cancel(): void {
    this.inputStep = -1;
    this.activeAnim = null;
    this.pending = [];
    this.cancelledFlag = false;
    this.readyAt = 0;
  }

  /**
   * Cancel the attack and the chain so the hero can move. A cancelled quick
   * attack keeps its rhythm: the next one starts no earlier than this one would
   * have ended, so cancelling frees movement without speeding up attacks.
   */
  cancelToMove(): void {
    const readyAt = this.activeAnim?.step === 0 ? this.activeAnim.endsAt : 0;
    this.cancel();
    this.readyAt = readyAt;
  }

  private isWindowOpen(time: number): boolean {
    if (this.cancelledFlag || this.inputStep < 0) return false;
    if (this.inputStep + 1 >= this.steps.length) return false;
    const step = this.steps[this.inputStep];
    if (!step) return false;
    const elapsed = time - this.inputStepStartedAt;
    return elapsed >= step.windowStartMs && elapsed <= step.windowEndMs;
  }

  private startAnimation(stepIndex: number, time: number): void {
    const step = this.steps[stepIndex];
    if (!step) return;
    this.activeAnim = {
      step: stepIndex,
      hitsAt: time + step.hitMs / this.rate,
      landed: false,
      endsAt: time + step.animationMs / this.rate,
    };
  }
}
