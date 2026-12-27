import {
  ABILITY_EFFECT,
  ABILITY_MAX,
  BANK_SHARE,
  LEVEL_ORDER,
  LEVEL_REWARD,
  SHOP_PRICE,
  WAGER,
  type AbilityId,
  type LevelId,
} from '@/config/run';
import type { BossId } from '@/content/bosses';

export type Abilities = Record<AbilityId, number>;

/** All the coins the hero had, bet with the gambler on beating the shadow of a son. */
export interface Bet {
  coins: number;
  /** A shadow is beaten: the gambler owes him this many times the coins. Until then 0. */
  times: number;
  /** He has left the village since. */
  out: boolean;
  /** A shadow has woken to him since. */
  fought: boolean;
}

/**
 * One roguelike run. Phaser-free so it is unit-tested.
 *
 * Death costs money only: gems are lost and 10% of coins remain. Abilities,
 * cleared levels, open portals and shops stay until a fresh game (`reset`), and so
 * does what the villagers hold for him.
 */
export class RunState {
  coins = 0;
  gems = 0;
  hp = 0;
  abilities: Abilities = { speed: 1, damage: 1, health: 1 };
  cleared = new Set<LevelId>();
  deaths = 0;
  /** How many of those deaths each boss caused: every death from the start of his fight to its end. */
  deathsTo: Record<BossId, number> = { son1: 0, son2: 0, son3: 0, haradhon: 0 };
  /** The boss whose fight has started and is not over yet. */
  foe: BossId | null = null;
  /** He has stood before a boss. */
  faced = false;
  bet: Bet | null = null;
  /** Bets he has made, and won. */
  bets = 0;
  betsWon = 0;
  /** He lost a bet, and the gambler has not said a word about it yet. */
  betLost = false;
  /** Gems he left with their keeper. Death does not reach them. */
  storedGems = 0;
  /** Judge mode (U on Level Select): every portal and shop open. Survives death and new runs. */
  allOpen = false;
  /** Judge mode: the hero takes no damage. Toggled with U on Level Select. */
  invincible = false;
  /** The coins and gems he entered the stage with. None in the village, and none once he died. */
  private purse: { coins: number; gems: number } | null = null;

  constructor() {
    this.hp = this.maxHp;
  }

  get maxHp(): number {
    return ABILITY_EFFECT.hpBase + ABILITY_EFFECT.hpPerLevel * (this.abilities.health - 1);
  }

  get damage(): number {
    return ABILITY_EFFECT.damageBase + ABILITY_EFFECT.damagePerLevel * (this.abilities.damage - 1);
  }

  get speedMultiplier(): number {
    return 1 + ABILITY_EFFECT.speedPerLevel * (this.abilities.speed - 1);
  }

  /** Portal I is always open; each later portal opens when the previous level is cleared. */
  isPortalOpen(level: string): boolean {
    const index = LEVEL_ORDER.indexOf(level as LevelId);
    if (index < 0) return false;
    if (index === 0 || this.allOpen) return true;
    return this.cleared.has(LEVEL_ORDER[index - 1]);
  }

  /** A shop opens once its captive is freed (its level cleared). */
  isShopOpen(ability: AbilityId): boolean {
    if (this.allOpen) return true;
    return Object.entries(LEVEL_REWARD).some(
      ([level, reward]) => reward?.ability === ability && this.cleared.has(level as LevelId),
    );
  }

  /**
   * Remember the money he brings into a stage. Not in the village: he shops there, and would get
   * the price back while keeping the upgrade.
   *
   * A bet is lost here, too: when he is back in the village without having beaten a shadow, or
   * anywhere once he ran from one. Returns the coins that cost him.
   */
  enterLevel(level: string): number {
    const home = level === 'hub';
    this.purse = home ? null : { coins: this.coins, gems: this.gems };
    const { bet } = this;
    if (!bet || bet.times) return 0;
    if (bet.fought || (bet.out && home)) {
      this.bet = null;
      this.betLost = true;
      return bet.coins;
    }
    bet.out ||= !home;
    return 0;
  }

  /**
   * He restarts the stage or leaves it by the menu, so what he picked up there is gone, or he could
   * collect it again and again. Who walks out by the cage or the portal keeps it.
   */
  abandonLevel(): void {
    if (this.purse) ({ coins: this.coins, gems: this.gems } = this.purse);
  }

  /** Boss beaten, captive freed. Returns the granted ability (if any). */
  clearLevel(level: LevelId): AbilityId | undefined {
    if (this.cleared.has(level)) return undefined;
    this.cleared.add(level);
    const reward = LEVEL_REWARD[level];
    if (!reward) return undefined;
    this.raise(reward.ability, reward.levels);
    if (reward.ability === 'health') this.hp = this.maxHp;
    return reward.ability;
  }

  coinPrice(ability: AbilityId): number {
    return SHOP_PRICE.coinBase * this.abilities[ability];
  }

  canUpgrade(ability: AbilityId): boolean {
    return this.abilities[ability] < ABILITY_MAX;
  }

  /** Normal boost: +1 level for coins. */
  buyWithCoins(ability: AbilityId): boolean {
    const price = this.coinPrice(ability);
    if (!this.canUpgrade(ability) || this.coins < price) return false;
    this.coins -= price;
    this.raise(ability, 1);
    return true;
  }

  /** Double boost: +2 levels for gems. */
  buyWithGems(ability: AbilityId): boolean {
    if (!this.canUpgrade(ability) || this.gems < SHOP_PRICE.gems) return false;
    this.gems -= SHOP_PRICE.gems;
    this.raise(ability, 2);
    return true;
  }

  /** The fight with a boss starts: from now on the hero's death is his. */
  face(boss: BossId): void {
    this.foe = boss;
    this.faced = true;
  }

  /** Levels in which a shadow waits that the gambler takes bets on. */
  get shadows(): LevelId[] {
    return LEVEL_ORDER.filter((level) => WAGER[level] && this.cleared.has(level));
  }

  /** The gambler takes all the coins. */
  placeBet(): boolean {
    if (this.bet || this.coins === 0 || this.shadows.length === 0) return false;
    this.bet = { coins: this.coins, times: 0, out: false, fought: false };
    this.coins = 0;
    this.bets += 1;
    this.betLost = false;
    return true;
  }

  /** A shadow wakes: who runs from it now loses his bet. */
  faceShadow(): void {
    if (this.bet) this.bet.fought = true;
  }

  /** The shadow in this level is beaten. Returns what the gambler owes for it; the first one counts. */
  beatShadow(level: LevelId): number {
    if (!this.bet || this.bet.times) return 0;
    this.bet.times = WAGER[level] ?? 0;
    return this.bet.coins * this.bet.times;
  }

  /** The gambler pays what he owes. Returns the bet that was won, if there was one. */
  collectBet(): Bet | null {
    const { bet } = this;
    if (!bet?.times) return null;
    this.coins += bet.coins * bet.times;
    this.bet = null;
    this.betsWon += 1;
    return bet;
  }

  storeGems(): void {
    this.storedGems += this.gems;
    this.gems = 0;
  }

  takeGems(): void {
    this.gems += this.storedGems;
    this.storedGems = 0;
  }

  /** Returns true when the hit was fatal. */
  takeDamage(amount: number): boolean {
    if (this.invincible) return false;
    this.hp = Math.max(0, this.hp - amount);
    return this.hp <= 0;
  }

  heal(amount: number): void {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  /** Death: lose the gems and 90% of the coins; powers and progress stay. */
  die(): { kept: number; lost: number } {
    const kept = Math.floor(this.coins * BANK_SHARE);
    const lost = this.coins - kept;
    this.deaths += 1;
    if (this.foe) this.deathsTo[this.foe] += 1;
    this.foe = null;
    this.coins = kept;
    this.gems = 0;
    this.purse = null; // the loss is final
    this.hp = this.maxHp;
    return { kept, lost };
  }

  /** Fresh game (title screen / after the ending). */
  reset(): void {
    this.coins = 0;
    this.gems = 0;
    this.purse = null;
    this.deaths = 0;
    this.deathsTo = { son1: 0, son2: 0, son3: 0, haradhon: 0 };
    this.foe = null;
    this.faced = false;
    this.bet = null;
    this.bets = 0;
    this.betsWon = 0;
    this.betLost = false;
    this.storedGems = 0;
    this.abilities = { speed: 1, damage: 1, health: 1 };
    this.cleared.clear();
    this.hp = this.maxHp;
  }

  /** U on Level Select: open everything; each press toggles invincibility. */
  toggleJudgeMode(): void {
    this.allOpen = true;
    this.invincible = !this.invincible;
    this.hp = this.maxHp;
  }

  private raise(ability: AbilityId, levels: number): void {
    const before = this.maxHp;
    this.abilities[ability] = Math.min(ABILITY_MAX, this.abilities[ability] + levels);
    if (ability === 'health') this.hp += this.maxHp - before;
  }
}

export const run = new RunState();
