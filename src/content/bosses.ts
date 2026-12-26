import { STORY } from '@/content/story';
import type { BossPlan, BossSense, BossStep, Wave } from '@/systems/BossBrain';
import type { BossPhase } from '@/systems/BossPhases';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  THE BOSSES LIVE HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Art, numbers and moves of Haradhon and his three possessed sons. Phaser-free.
 * `systems/BossBrain` plays the moves; `entities/bosses/Boss` acts them out.
 */
export type BossId = 'son1' | 'son2' | 'son3' | 'haradhon';

export type AttackId = 'attack1' | 'attack2' | 'attack3';
export type BossAnim = 'idle' | 'run' | 'jump' | 'fall' | 'hurt' | 'death' | AttackId;

/** One animation: a row of the boss's sheet. */
export interface BossRow {
  row: number;
  frames: number;
  fps: number;
}

/** An attack animation. Sizes are in art px, facing right. */
export interface BossAttack extends BossRow {
  /** Frames of wind-up, held as the warning. The swing starts on the next frame. */
  windup: number;
  /** Index of the frame where the weapon connects: the hit lands when it appears. */
  impact: number;
  /** Hit area: in front of and behind the middle of the body, and up from the feet. */
  hitbox: { reach: number; back: number; height: number };
  /** A step forward with the swing, px/s: it closes in for the next one, or ends a charge. */
  lunge?: number;
}

export interface BossDef {
  name: string;
  hp: number;
  /** Damage of a swing. Touching him, or a shockwave, costs 1. */
  damage: number;
  /** Walking speed, px/s. */
  walk: number;
  /** Nearer than this he fights hand to hand, px. Keep it inside his weapon's reach. */
  close: number;
  /** Set for a boss who floats, with his feet this many px above the ground. */
  hover?: number;
  /** He stands idle until the hero is this near, px. The hero sees about 400 px ahead. */
  wake: number;
  sheet: {
    /** Texture key; the file is relative to src/assets/. */
    key: string;
    file: string;
    /** Every frame is centred on the body, so flipping keeps him in place. */
    frame: { width: number; height: number };
    columns: number;
    /** Where his soles are, down from the top of a frame. */
    feet: number;
    /** Body box: centred in the frame, standing on `feet`. Like the hero's, it leaves out the head. */
    body: { w: number; h: number };
    /** Height of the figure, head included. */
    tall: number;
  };
  anims: {
    idle: BossRow;
    run: BossRow;
    /** `stun` is the frame he holds while stunned: the one where he recoils most. */
    hurt: BossRow & { stun: number };
    death: BossRow;
    jump?: BossRow;
    fall?: BossRow;
  };
  attacks: Partial<Record<AttackId, BossAttack>>;
  plan: BossPlan;
  /** Marks of his health where the fight changes, from high to low. */
  phases?: BossPhase[];
}

/** How large the art is drawn. The bosses stand almost twice as tall as the hero (44 px). */
export const BOSS_SCALE = 1.6;

/** The sons leave a shadow behind, met on return visits. Beating Haradhon ends the run. */
export type ShadowId = Exclude<BossId, 'haradhon'>;
const SHADOW_IDS: ShadowId[] = ['son1', 'son2', 'son3'];

/**
 * How much stronger a shadow is than the boss himself. `pace` speeds up his walk, warnings and
 * attacks, but not the openings after them. His damage stays the same.
 */
export const SHADOW = { health: 2, pace: 1.25 };

/**
 * `boss` is the man himself, `shadow` his stronger shadow on a return visit, and `summoned` a
 * shadow that Haradhon calls: as strong as the man was, with more health for a hero who bought
 * damage.
 */
export type BossRole = 'boss' | 'shadow' | 'summoned';

/** Health grows half as fast as the hero's damage, so upgrades help but never kill in one combo. */
export function scaledHp(hp: number, heroDamage: number): number {
  return Math.round(hp * (1 + (heroDamage - 1) / 2));
}

/**
 * The sons Haradhon calls have their old health, and `growth` of it more for each point of damage
 * above `from`: what the hero has when he reaches the Keep without having bought any.
 */
const SUMMONED = { from: 1.5, growth: 0.25 };

/** The first fight with a son comes before most upgrades, so his health is fixed. */
export function bossHp(id: BossId, role: BossRole, heroDamage: number): number {
  const { hp } = BOSSES[id];
  if (role === 'shadow') return scaledHp(hp * SHADOW.health, heroDamage);
  if (role === 'summoned') {
    return Math.round(hp * (1 + SUMMONED.growth * Math.max(0, heroDamage - SUMMONED.from)));
  }
  return id === 'haradhon' ? scaledHp(hp, heroDamage) : hp;
}

const warn = (pose: BossAnim, ms: number, ghosts = false): BossStep => ({
  do: 'warn',
  pose,
  ms,
  ghosts,
});
const swing = (attack: AttackId, wave?: Wave): BossStep => ({ do: 'swing', attack, wave });
const leap = (attack: AttackId): BossStep => ({ do: 'leap', attack });
const charge = (attack: AttackId, past = 80): BossStep => ({
  do: 'charge',
  ms: 1500,
  past,
  atHero: [swing(attack)],
});
/** Leaps and charges need room: from up close he springs back first. */
const back = (see: BossSense, pose: BossAnim): BossStep[] =>
  see.close ? [{ do: 'back', pose, ms: 320 }] : [];
/**
 * The hero's opening. After dodging he needs about 0.5 s to come back, so 1300 ms leaves
 * time for Space, A and 2000 ms for Space, A, S. Leaps, charges and dives earn the long one.
 */
const rest = (ms: number): BossStep => ({ do: 'rest', ms });
const stalk = (ms: number): BossStep => ({ do: 'stalk', ms });
const reel: BossStep = { do: 'reel', ms: 250 };
/** Haradhon leaves the fight to the shadow of a son. When it is beaten he comes back, and does `then`. */
const callSon = (son: ShadowId, then = [rest(1300), stalk(600)]): BossStep[] => [
  reel,
  { do: 'rise', ms: 900 },
  { do: 'call', son, ms: 900 },
  { do: 'watch' },
  { do: 'land' },
  ...then,
];
/**
 * Haradhon puts out the light and vanishes. Each attack comes from right beside the hero, on
 * either side, and only the mark shows where. The warning is shorter than in the light.
 */
const fromTheDark = (attacks: readonly AttackId[]): BossStep[] => [
  { do: 'dark', ms: 800 },
  ...attacks.flatMap((attack): BossStep[] => [
    { do: 'lurk', min: 400, max: 1300 },
    warn(attack, 450),
    swing(attack),
  ]),
  { do: 'light' },
  rest(2000),
  stalk(600),
];
const ONE_FROM_THE_DARK: AttackId[] = ['attack1'];
const THREE_FROM_THE_DARK: AttackId[] = ['attack1', 'attack1', 'attack3'];

export const BOSSES: Record<BossId, BossDef> = {
  /**
   * Youngest Son: slashes, and every third move is a leaping cut. From afar he always leaps.
   * Wounded, he leaps every second move, and the cut sends a shockwave.
   */
  son1: {
    name: STORY.levels.water.boss,
    hp: 16,
    damage: 1,
    walk: 120,
    close: 104,
    wake: 260,
    sheet: {
      key: 'boss-son1',
      file: 'bosses/son1.png',
      frame: { width: 156, height: 88 },
      columns: 8,
      feet: 86,
      body: { w: 22, h: 40 },
      tall: 50,
    },
    anims: {
      idle: { row: 0, frames: 4, fps: 6 },
      run: { row: 1, frames: 8, fps: 10 },
      jump: { row: 2, frames: 2, fps: 8 },
      fall: { row: 3, frames: 2, fps: 8 },
      hurt: { row: 6, frames: 3, fps: 12, stun: 0 },
      death: { row: 7, frames: 7, fps: 9 },
    },
    attacks: {
      attack1: {
        row: 4,
        frames: 4,
        fps: 10,
        windup: 2,
        impact: 2,
        hitbox: { reach: 68, back: 10, height: 52 },
      },
      attack2: {
        row: 5,
        frames: 4,
        fps: 10,
        windup: 2,
        impact: 2,
        hitbox: { reach: 70, back: 8, height: 76 },
      },
    },
    plan: (see, turn, wary) => {
      const slashes = see.wounded ? 1 : 2;
      if (see.close && !wary && turn % (slashes + 1) < slashes) {
        return [warn('attack1', 700), swing('attack1'), rest(1300), stalk(700)];
      }
      return [
        ...back(see, 'jump'),
        warn('attack2', 450, see.wounded),
        leap('attack2'),
        swing('attack2', see.wounded ? 'front' : undefined),
        rest(2000),
        stalk(700),
      ];
    },
  },

  /**
   * Middle Son: two swings up close, then a charge, in turns. From afar he always charges.
   * Wounded, he charges twice in a row.
   */
  son2: {
    name: STORY.levels.grove.boss,
    hp: 22,
    damage: 2,
    walk: 130,
    close: 84,
    wake: 260,
    sheet: {
      key: 'boss-son2',
      file: 'bosses/son2.png',
      frame: { width: 132, height: 84 },
      columns: 11,
      feet: 82,
      body: { w: 24, h: 38 },
      tall: 44,
    },
    anims: {
      idle: { row: 0, frames: 10, fps: 10 },
      run: { row: 1, frames: 8, fps: 14 },
      hurt: { row: 5, frames: 3, fps: 12, stun: 0 },
      death: { row: 6, frames: 11, fps: 10 },
    },
    attacks: {
      attack1: {
        row: 2,
        frames: 7,
        fps: 12,
        windup: 4,
        impact: 4,
        hitbox: { reach: 54, back: 10, height: 72 },
      },
      attack2: {
        row: 3,
        frames: 6,
        fps: 12,
        windup: 3,
        impact: 3,
        hitbox: { reach: 54, back: 34, height: 66 },
      },
      attack3: {
        row: 4,
        frames: 9,
        fps: 14,
        windup: 4,
        impact: 6,
        hitbox: { reach: 54, back: 10, height: 36 },
        lunge: 360,
      },
    },
    plan: (see, turn, wary) => {
      if (see.close && !wary && turn % 2 === 0) {
        return [
          warn('attack1', 550),
          swing('attack1'),
          warn('attack2', 320),
          swing('attack2'),
          rest(1300),
          stalk(600),
        ];
      }
      return [
        ...back(see, 'attack3'),
        warn('attack3', 600),
        ...(see.wounded ? [charge('attack3', 240), warn('attack3', 450)] : []),
        charge('attack3'),
        rest(2000),
        stalk(600),
      ];
    },
  },

  /**
   * Eldest Son: floats out of reach, dives, and must then stand for a moment.
   * Wounded, he slams his staff on landing and sends a shockwave each way.
   */
  son3: {
    name: STORY.levels.thicket.boss,
    hp: 24,
    damage: 2,
    walk: 0,
    close: 132,
    hover: 170,
    wake: 150, // in the dark the hero sees 230 px
    sheet: {
      key: 'boss-son3',
      file: 'bosses/son3.png',
      frame: { width: 240, height: 158 },
      columns: 8,
      feet: 143,
      body: { w: 26, h: 44 },
      tall: 54,
    },
    anims: {
      idle: { row: 0, frames: 8, fps: 9 },
      run: { row: 1, frames: 8, fps: 12 },
      jump: { row: 2, frames: 2, fps: 8 },
      fall: { row: 3, frames: 2, fps: 8 },
      hurt: { row: 6, frames: 3, fps: 12, stun: 0 },
      death: { row: 7, frames: 7, fps: 8 },
    },
    attacks: {
      attack1: {
        row: 4,
        frames: 8,
        fps: 12,
        windup: 3,
        impact: 3,
        hitbox: { reach: 84, back: 10, height: 70 },
      },
      attack2: {
        row: 5,
        frames: 8,
        fps: 12,
        windup: 4,
        impact: 5,
        hitbox: { reach: 96, back: 10, height: 66 },
      },
    },
    plan: (see, _turn, wary) => {
      // On the ground his rest is over: strike if the hero stayed close, then take off.
      if (see.grounded) {
        const swipe = [warn('attack1', 600), swing('attack1')];
        return [...(see.close && !wary ? swipe : []), { do: 'float', ms: 1300 }];
      }
      const slam = [warn('attack2', 420, true), swing('attack2', 'both')];
      return [warn('jump', 500), { do: 'dive' }, ...(see.wounded ? slam : []), rest(2000)];
    },
  },

  /**
   * Haradhon: a three-swing combo up close, and between combos his sons' leap and charge in turns.
   * Wounded, he charges twice. At each mark of his health he calls a son's shadow, and after the
   * last one he attacks from the dark. He calls bats only between the second and the third,
   * and right after the second he strikes from the dark once.
   */
  haradhon: {
    name: STORY.levels.castle.boss,
    hp: 56, // grows with the hero's damage: 70 at damage level 2, 154 at level 8
    damage: 2,
    walk: 130,
    close: 96,
    wake: 260,
    sheet: {
      key: 'boss-haradhon',
      file: 'bosses/haradhon.png',
      frame: { width: 188, height: 107 },
      columns: 8,
      feet: 105,
      body: { w: 24, h: 40 },
      tall: 52,
    },
    anims: {
      idle: { row: 0, frames: 8, fps: 8 },
      run: { row: 1, frames: 8, fps: 12 },
      jump: { row: 2, frames: 2, fps: 8 },
      fall: { row: 3, frames: 2, fps: 8 },
      hurt: { row: 7, frames: 4, fps: 14, stun: 1 },
      death: { row: 8, frames: 6, fps: 7 },
    },
    attacks: {
      attack1: {
        row: 4,
        frames: 4,
        fps: 10,
        windup: 2,
        impact: 2,
        hitbox: { reach: 60, back: 10, height: 42 },
        lunge: 340,
      },
      attack2: {
        row: 5,
        frames: 4,
        fps: 10,
        windup: 1,
        impact: 2,
        hitbox: { reach: 82, back: 44, height: 54 },
        lunge: 340,
      },
      attack3: {
        row: 6,
        frames: 4,
        fps: 10,
        windup: 2,
        impact: 2,
        hitbox: { reach: 70, back: 8, height: 92 },
      },
    },
    phases: [
      { at: 0.75, answer: callSon('son1') },
      { at: 0.5, answer: callSon('son2', fromTheDark(ONE_FROM_THE_DARK)), bats: 2 },
      { at: 0.25, answer: callSon('son3'), blind: ONE_FROM_THE_DARK },
      { at: 0.1, answer: [reel, ...fromTheDark(THREE_FROM_THE_DARK)], blind: THREE_FROM_THE_DARK },
    ],
    plan: (see, turn, wary) => {
      if (see.blind.length > 0) return fromTheDark(see.blind);
      if (see.canSummon) return [warn('attack3', 600), { do: 'summon' }, rest(500), stalk(500)];
      if (see.close && !wary && turn % 2 === 0) {
        return [
          warn('attack1', 520),
          swing('attack1'),
          warn('attack2', 280),
          swing('attack2'),
          warn('attack3', 420),
          swing('attack3'),
          rest(1400),
          stalk(600),
        ];
      }
      if (turn % 4 < 2) {
        return [
          ...back(see, 'jump'),
          warn('attack3', 480, true),
          leap('attack3'),
          swing('attack3', 'both'),
          rest(2000),
          stalk(600),
        ];
      }
      return [
        ...back(see, 'jump'),
        warn('attack2', 560),
        ...(see.wounded ? [charge('attack2', 240), warn('attack2', 450)] : []),
        charge('attack2'),
        rest(2000),
        stalk(600),
      ];
    },
  },
};

/** A drawing of a boss: himself or his shadow. Both sheets have the same layout. */
export interface BossLook {
  id: BossId;
  shadow: boolean;
  /** Texture key; the file is relative to src/assets/. */
  key: string;
  file: string;
}

export function bossLook(id: BossId, shadow = false): BossLook {
  const { key, file } = BOSSES[id].sheet;
  if (!shadow) return { id, shadow, key, file };
  return { id, shadow, key: `${key}-shadow`, file: file.replace('.png', '-shadow.png') };
}

export const BOSS_LOOKS: BossLook[] = [
  ...(Object.keys(BOSSES) as BossId[]).map((id) => bossLook(id)),
  ...SHADOW_IDS.map((id) => bossLook(id, true)),
];
