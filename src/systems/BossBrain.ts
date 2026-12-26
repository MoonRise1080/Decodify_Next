import type { AttackId, BossAnim, BossAttack, ShadowId } from '@/content/bosses';
import type { ArenaEnd } from '@/systems/Arena';

/** What a boss knows each frame. Distances are in px. */
export interface BossSense {
  /** Sideways distance to the hero. */
  distance: number;
  /** Near enough to fight hand to hand (`close` in his BossDef). */
  close: boolean;
  /** How far the hero is in front of him: negative when behind his back. */
  ahead: number;
  /** How far the hero's feet are above his own. */
  heroAbove: number;
  /** Standing on the ground. */
  grounded: boolean;
  /** The end of his arena, when he touches it on the side he faces. */
  end: ArenaEnd | null;
  /** At or below half health. */
  wounded: boolean;
  /** Ready to call more bats (Haradhon). */
  canSummon: boolean;
  /** The son's shadow he called is still standing (Haradhon). */
  guarded: boolean;
  /** The attacks he is ready to make from the dark; empty while he is not (Haradhon). */
  blind: readonly AttackId[];
}

/** Which way a strike sends shockwaves along the ground. */
export type Wave = 'front' | 'both';

/** One thing a boss does. A move is a list of these, played in order. */
export type BossStep =
  /** Walk after the hero, until he is close or the time is up. */
  | { do: 'stalk'; ms: number }
  /** Hang in the air near the hero, for the whole time. */
  | { do: 'float'; ms: number }
  /** Spring away from the hero, to make room for a leap or a charge. */
  | { do: 'back'; pose: BossAnim; ms: number }
  /**
   * Face the hero and hold a pose under the warning mark. A hit delays it; the hero's combo can
   * cancel it if a swing comes next (see `cancel`).
   * `ghosts` shows the mark for shockwaves instead of the usual one.
   */
  | { do: 'warn'; pose: BossAnim; ms: number; ghosts?: boolean }
  /** Jump at the hero, raising the weapon for `attack` on the way down. Ends on landing. */
  | { do: 'leap'; attack: AttackId }
  /** Fly at the hero. Ends on the ground. */
  | { do: 'dive' }
  /**
   * Run in a straight line; on reaching the hero, `atHero` comes next. If the hero jumps over
   * him he stops `past` px behind the hero, or runs into a wall and is stunned.
   */
  | { do: 'charge'; ms: number; past: number; atHero: BossStep[] }
  /** Swing the weapon. The brain adds the `strike` that follows. */
  | { do: 'swing'; attack: AttackId; wave?: Wave }
  /** The weapon connects: the hit lands when this step starts. */
  | { do: 'strike'; attack: AttackId; wave?: Wave }
  /** Call bats. */
  | { do: 'summon' }
  /** Stand still: the hero's opening. */
  | { do: 'rest'; ms: number }
  /** Ran into a wall: the longest opening. */
  | { do: 'stunned'; ms: number }
  /** Called into a fight: he takes shape. */
  | { do: 'appear'; ms: number }
  /** A blow has carried him to a mark of his health (BossPhases): he reels before he answers. */
  | { do: 'reel'; ms: number }
  /** Rise out of the hero's reach. */
  | { do: 'rise'; ms: number }
  /** Call the shadow of a son, who fights for him. */
  | { do: 'call'; son: ShadowId; ms: number }
  /** Hang in the air until that shadow is beaten. */
  | { do: 'watch' }
  /** Come back down. Ends on the ground. */
  | { do: 'land' }
  /** The light closes in around the hero. From here to `light`, a warning is only its mark. */
  | { do: 'dark'; ms: number }
  /** Gone in the dark, for a random time from `min` to `max` ms. */
  | { do: 'lurk'; min: number; max: number }
  /** The light returns. */
  | { do: 'light' };

/**
 * Chooses the next move. Called when the previous move is over; `turn` counts
 * the moves so far, for bosses that alternate. `wary` after the hero cancelled his
 * swing: now he must not fight hand to hand, or one combo after another would leave
 * him no move at all.
 */
export type BossPlan = (see: BossSense, turn: number, wary: boolean) => BossStep[];

/** Farther than this he only follows: the hero is off the screen or has left the arena. */
const FAR = 560;
/** A charge turns into its swing when the hero is this far in front of him... */
const CHARGE_REACH = 90;
/** ...unless the hero has jumped this high. */
const JUMPED = 20;
/** How long a wall stuns him, ms: time for the hero's whole combo. */
const WALL_STUN_MS = 3000;
/** How long he holds the end of a swing, ms. Part of the hero's opening. */
const FOLLOW_THROUGH_MS = 200;
/** Give up on landing after this long, ms, so a boss can never hang in the air. */
const MAX_FLIGHT_MS = 2500;
/** He is already on his way: a hit cannot stun him. */
const UNSTOPPABLE = new Set<BossStep['do']>(['back', 'leap', 'dive', 'charge', 'swing']);
/** Openings end on time even if he is stunned meanwhile, or hitting him could go on forever. */
const OPENINGS = new Set<BossStep['do']>(['stalk', 'float', 'rest', 'stunned']);
/** What hand-to-hand fighting is made of. */
const HAND_TO_HAND = new Set<BossStep['do']>(['warn', 'swing', 'strike']);
/** The hero's opening after cancelling a swing, ms: time for S to land after A. */
const CANCELLED_MS = 1300;
/** Nothing can touch him, and he touches nothing: he is out of reach, or not really there. */
const UNTOUCHABLE = new Set<BossStep['do']>([
  'appear',
  'reel',
  'rise',
  'call',
  'watch',
  'land',
  'dark',
  'lurk',
]);

export interface BrainOptions {
  /** How he moves between attacks. */
  gait?: 'stalk' | 'float';
  /** Everything but the openings goes this much faster. Steps and `time` count in his own ms. */
  pace?: number;
  /** From 0 to 1, for what he leaves to chance. */
  random?: () => number;
}

/**
 * Plays a boss's moves step by step: what to do next, and when. Phaser-free, so
 * the timing is unit-tested; the Boss turns each step into movement, animation
 * and hits. Time is counted in frame deltas, so pausing the game pauses it too.
 */
export class BossBrain {
  private queue: BossStep[];
  private current: BossStep | null = null;
  private elapsed = 0;
  /** True once a leap or dive has really left the ground. */
  private flew = false;
  private turn = 0;
  private stunLeft = 0;
  /** The hero cancelled his last swing. */
  private wary = false;
  /** Drawn anew for every step. */
  private chance = 0;
  private readonly gait: 'stalk' | 'float';
  private readonly pace: number;
  private readonly random: () => number;

  constructor(
    private readonly plan: BossPlan,
    private readonly attacks: Partial<Record<AttackId, BossAttack>>,
    { gait = 'stalk', pace = 1, random = Math.random }: BrainOptions = {},
  ) {
    this.gait = gait;
    this.pace = pace;
    this.random = random;
    this.queue = [{ do: gait, ms: 900 }]; // he starts by coming closer
  }

  /** The step being played, or null before the first update. */
  get step(): BossStep | null {
    return this.current;
  }

  /** How long the current step has lasted, in his own ms (see `pace`). */
  get time(): number {
    return this.elapsed;
  }

  /** The steps already planned after the current one. */
  get ahead(): readonly BossStep[] {
    return this.queue;
  }

  get stunned(): boolean {
    return this.stunLeft > 0;
  }

  get untouchable(): boolean {
    return this.current !== null && UNTOUCHABLE.has(this.current.do);
  }

  /** The hero hit him. Returns true if that stuns him: not when he is already on his way. */
  stun(ms: number): boolean {
    if (this.current && UNSTOPPABLE.has(this.current.do)) return false;
    if (this.untouchable) return false;
    this.stunLeft = Math.max(this.stunLeft, ms); // a light hit does not wake him from a heavy one
    return true;
  }

  /** He is swinging his weapon at the hero, or about to. Leaps, dives and charges are not swings. */
  get swinging(): boolean {
    if (!this.current || !HAND_TO_HAND.has(this.current.do)) return false;
    return this.current.do === 'swing' || this.queue.slice(0, this.blows).some(isSwing);
  }

  /**
   * The hero's combo breaks his swing, and the ones that would follow it. He goes straight to
   * the opening after them. Returns false if there was no swing to cancel.
   */
  cancel(): boolean {
    if (!this.swinging) return false;
    this.queue.splice(0, this.blows);
    if (this.queue[0]?.do !== 'rest') this.queue.unshift({ do: 'rest', ms: CANCELLED_MS });
    this.current = null;
    this.wary = true;
    return true;
  }

  /** How many of the steps right after this one still belong to the same swings. */
  private get blows(): number {
    const end = this.queue.findIndex((step) => !HAND_TO_HAND.has(step.do));
    return end < 0 ? this.queue.length : end;
  }

  /** Drop whatever he is doing or has planned, and do this instead. */
  interrupt(steps: readonly BossStep[]): void {
    this.queue = [...steps];
    this.current = null;
    this.stunLeft = 0;
  }

  /** Advance by `delta` ms. Returns the steps that start now, in order. */
  update(delta: number, see: BossSense): BossStep[] {
    if (this.stunned) {
      this.stunLeft -= delta;
      if (this.current && OPENINGS.has(this.current.do)) this.elapsed += delta;
      return [];
    }
    this.elapsed += this.current && OPENINGS.has(this.current.do) ? delta : delta * this.pace;
    const started: BossStep[] = [];
    // Several steps can start at once (a summon takes no time). Bounded, so a
    // plan made only of instant steps cannot freeze the game.
    for (let i = 0; i < 10 && (!this.current || this.isOver(this.current, see)); i++) {
      this.current = this.next(see);
      this.elapsed = 0;
      this.flew = false;
      this.chance = this.random();
      if (this.current) started.push(this.current);
    }
    return started;
  }

  private next(see: BossSense): BossStep | null {
    if (this.queue.length === 0) {
      if (see.distance > FAR) this.queue = [{ do: this.gait, ms: 400 }];
      else {
        this.queue = this.plan(see, this.turn++, this.wary);
        this.wary = false;
      }
    }
    const step = this.queue.shift() ?? null;
    if (step?.do === 'swing') {
      this.queue.unshift({ do: 'strike', attack: step.attack, wave: step.wave });
    }
    return step;
  }

  private isOver(step: BossStep, see: BossSense): boolean {
    switch (step.do) {
      case 'stalk':
        return this.elapsed >= step.ms || see.close;
      case 'leap':
      case 'dive':
        // On a fast screen a frame can pass without a physics step, and he then
        // still seems to stand just after take-off. He lands only after flying.
        if (!see.grounded) this.flew = true;
        return (this.flew && see.grounded) || this.elapsed >= MAX_FLIGHT_MS;
      case 'charge':
        if (see.end === 'wall') {
          this.queue = [{ do: 'stunned', ms: WALL_STUN_MS }];
          return true;
        }
        if (see.ahead > 0 && see.ahead < CHARGE_REACH && see.heroAbove < JUMPED) {
          this.queue.unshift(...step.atHero);
          return true;
        }
        return see.end === 'drop' || see.ahead < -step.past || this.elapsed >= step.ms;
      case 'swing':
        return this.elapsed >= swingMs(this.attacks[step.attack]);
      case 'strike':
        return this.elapsed >= followMs(this.attacks[step.attack]);
      case 'watch':
        return !see.guarded;
      case 'land':
        return see.grounded || this.elapsed >= MAX_FLIGHT_MS;
      case 'lurk':
        return this.elapsed >= step.min + (step.max - step.min) * this.chance;
      case 'summon':
      case 'light':
        return true;
      default:
        return this.elapsed >= step.ms;
    }
  }
}

const isSwing = (step: BossStep) => step.do === 'swing';

/** From the first frame after the wind-up to the frame where the weapon connects, ms. */
export function swingMs(attack?: BossAttack): number {
  return attack ? ((attack.impact - attack.windup) / attack.fps) * 1000 : 0;
}

/** From the impact to the end of the swing, held for a moment, ms. */
function followMs(attack?: BossAttack): number {
  return attack ? ((attack.frames - attack.impact) / attack.fps) * 1000 + FOLLOW_THROUGH_MS : 0;
}
