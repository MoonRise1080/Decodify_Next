/**
 * Roguelike run numbers: abilities, shop prices, rewards. Tune freely.
 */
export type AbilityId = 'speed' | 'damage' | 'health';
export type LevelId = 'ghat' | 'grove' | 'thicket' | 'keep';

/** Portal order in the Hub. A portal opens when the previous level is cleared. */
export const LEVEL_ORDER: LevelId[] = ['ghat', 'grove', 'thicket', 'keep'];

export const ABILITY_MAX = 8;

/** Clearing a level frees its captive, who opens this shop and teaches its skill. */
export const LEVEL_REWARD: Partial<Record<LevelId, AbilityId>> = {
  ghat: 'speed',
  grove: 'damage',
  thicket: 'health',
};

export type SkillId = 'dash' | 'attackSpeed' | 'invulnerability';

/** The skill that each shop teaches, and improves for gems. */
export const SHOP_SKILL: Record<AbilityId, SkillId> = {
  speed: 'dash',
  damage: 'attackSpeed',
  health: 'invulnerability',
};

/**
 * What a skill does at each level: first as it is taught, for free, then after each upgrade.
 * `gems` are the prices of those upgrades.
 */
export const SKILLS: Record<SkillId, { levels: number[]; gems: number[] }> = {
  /** He can dash once in so many ms. */
  dash: { levels: [1500, 1200, 900, 650], gems: [1, 2, 3] },
  /**
   * His attacks play so many times as fast. Keep it under 1.33: from there on a quick attack lands
   * within the 120 ms in which an enemy takes no second hit (Enemy.hit).
   */
  attackSpeed: { levels: [1.08, 1.16, 1.24, 1.32], gems: [2, 4, 6] },
  /** After a hit no enemy can hurt him for so many ms. Until he learns it: TUNING.invulnMs. */
  invulnerability: { levels: [1500, 2000, 2500, 3000], gems: [3, 6, 9] },
};

export const ABILITY_EFFECT = {
  /** Run speed multiplier per level above 1. */
  speedPerLevel: 0.1,
  /** Attack damage = base + perLevel * (level - 1). */
  damageBase: 1,
  damagePerLevel: 0.5,
  /** Max HP = base + perLevel * (level - 1). */
  hpBase: 5,
  hpPerLevel: 2,
};

export const SHOP_PRICE = {
  /** Coins for +1 level: coinBase * current level. */
  coinBase: 8,
};

/** The gambler pays a bet so many times over when the shadow in this level is beaten. */
export const WAGER: Partial<Record<LevelId, number>> = { ghat: 2, grove: 3, thicket: 4 };

/** Share of carried coins that survives death. */
export const BANK_SHARE = 0.1;
