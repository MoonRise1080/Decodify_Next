/**
 * Roguelike run numbers: abilities, shop prices, rewards. Tune freely.
 */
export type AbilityId = 'speed' | 'damage' | 'health';
export type LevelId = 'ghat' | 'grove' | 'thicket' | 'keep';

/** Portal order in the Hub. A portal opens when the previous level is cleared. */
export const LEVEL_ORDER: LevelId[] = ['ghat', 'grove', 'thicket', 'keep'];

export const ABILITY_MAX = 8;

/** Clearing a level frees its captive, opens their shop and grants a power. */
export const LEVEL_REWARD: Partial<Record<LevelId, { ability: AbilityId; levels: number; captive: 1 | 2 | 3 }>> = {
  ghat: { ability: 'speed', levels: 1, captive: 1 },
  grove: { ability: 'damage', levels: 1, captive: 2 },
  thicket: { ability: 'health', levels: 3, captive: 3 },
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
  /** Gems for +2 levels (double boost). */
  gems: 1,
};

/** The gambler pays a bet so many times over when the shadow in this level is beaten. */
export const WAGER: Partial<Record<LevelId, number>> = { ghat: 2, grove: 3, thicket: 4 };

/** Share of carried coins that survives death. */
export const BANK_SHARE = 0.1;
