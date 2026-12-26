import type { AttackId } from '@/content/bosses';
import type { BossStep } from '@/systems/BossBrain';

/** A part of a boss fight, begun when his health falls to a mark. */
export interface BossPhase {
  /** The mark: a share of his full health. */
  at: number;
  /** What he does at once, whatever he was doing. Must end with a rest: see `BossPhases.end`. */
  answer: readonly BossStep[];
  /** Until the next mark he keeps up to this many bats alive. */
  bats?: number;
  /** Until the next mark he puts out the light now and then, and makes these attacks from the dark. */
  blind?: readonly AttackId[];
}

/** Damage has fractions, so a health this close to a mark has reached it. */
const CLOSE_ENOUGH = 0.001;

/**
 * Splits a boss's health at marks no blow can carry past: his health stops there until he has
 * played his answer. So even a hero who could kill him in one combo sees every phase.
 * Phaser-free.
 */
export class BossPhases {
  /** How many phases have begun. */
  private begun = 0;
  private answering = false;

  constructor(
    private readonly phases: readonly BossPhase[],
    private readonly maxHp: number,
  ) {}

  /** The phase he is in; undefined before the first mark. */
  get now(): BossPhase | undefined {
    return this.phases[this.begun - 1];
  }

  /** How much of a blow counts: none of it goes past the mark he has to answer first. */
  limit(damage: number, hp: number): number {
    return Math.min(damage, hp - this.floor);
  }

  /** Call after every hit. Returns his answer if a phase begins now. */
  begin(hp: number): readonly BossStep[] | null {
    if (this.answering || this.begun === this.phases.length) return null;
    if (hp > this.floor + CLOSE_ENOUGH) return null;
    this.answering = true;
    return this.phases[this.begun++]!.answer;
  }

  /** The answer is over: from now on he can be hurt down to the next mark. */
  end(): void {
    this.answering = false;
  }

  private get floor(): number {
    const mark = this.answering ? this.now : this.phases[this.begun];
    return mark ? mark.at * this.maxHp : 0;
  }
}
