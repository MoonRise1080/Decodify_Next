/**
 * Roguelike run numbers: abilities, shop prices, rewards. Tune freely.
 */
export type AbilityId = 'speed' | 'damage' | 'health';
export type LevelId = 'ghat' | 'grove' | 'thicket' | 'keep';

/** Portal order in the Hub. A portal opens when the previous level is cleared. */
export const LEVEL_ORDER: LevelId[] = ['ghat', 'grove', 'thicket', 'keep'];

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

/** What an ability gives at each level. */
export const ABILITY_LEVELS: Record<AbilityId, number[]> = {
  /** Times his run speed. The maps are tested up to here. */
  speed: [1, 1.06, 1.12, 1.18, 1.24, 1.3, 1.36, 1.42, 1.48, 1.54, 1.6, 1.66, 1.72, 1.78, 1.84],
  /** Times the damage of his attacks. From 5 on a quick attack alone kills a mimic. */
  damage: [1, 1.3, 1.6, 1.9, 2.2, 2.5, 2.8, 3.1, 3.4, 3.7, 4, 4.3, 4.6, 4.9, 5.2],
  /** Max HP, in hearts. */
  health: [5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
};

/**
 * Coins for each upgrade of an ability, the same in every shop. They rise slowly at first, so that
 * the coins he finds before Haradhon make him strong enough, and then faster and faster.
 */
export const COIN_PRICES = [8, 9, 10, 11, 12, 14, 16, 20, 25, 31, 37, 44, 52, 60];

/** The gambler pays a bet so many times over when the shadow in this level is beaten. */
export const WAGER: Partial<Record<LevelId, number>> = { ghat: 2, grove: 3, thicket: 4 };

/** Share of carried coins that survives death. */
export const BANK_SHARE = 0.1;
