import {
  ABILITY_LEVELS,
  BANK_SHARE,
  COIN_PRICES,
  LEVEL_ORDER,
  LEVEL_REWARD,
  SHOP_SKILL,
  SKILLS,
  WAGER,
  type AbilityId,
  type LevelId,
  type SkillId,
} from '@/config/run';
import type { BossId } from '@/content/bosses';

export type Abilities = Record<AbilityId, number>;
export type Skills = Record<SkillId, number>;

/** All the coins the hero had, bet with the gambler. */
export interface Bet {
  coins: number;
  /** He bet on clearing this stage at his first try, for a gem. Without it, on beating a shadow. */
  stage?: LevelId;
  /** Won: the gambler owes him this many times the coins, and for a stage the gem. Until then 0. */
  times: number;
  /** He has left the village since. */
  out: boolean;
  /** A shadow has woken to him since, or he is in the stage he bet on: now he wins or loses. */
  begun: boolean;
}

/**
 * One roguelike run. Phaser-free so it is unit-tested.
 *
 * Death costs money only: gems are lost and 10% of coins remain. Abilities, skills,
 * cleared levels, open portals and shops stay until a fresh game (`reset`), and so
 * does what the villagers hold for him.
 */
export class RunState {
  coins = 0;
  gems = 0;
  hp = 0;
  abilities: Abilities = { speed: 1, damage: 1, health: 1 };
  /** Levels of his skills: 0 as long as nobody has taught him. */
  skills: Skills = { dash: 0, attackSpeed: 0, invulnerability: 0 };
  cleared = new Set<LevelId>();
  /** Stages he has been in, cleared or not. */
  tried = new Set<LevelId>();
  deaths = 0;
  /** How many of those deaths each boss caused: every death from the start of his fight to its end. */
  deathsTo: Record<BossId, number> = { son1: 0, son2: 0, son3: 0, haradhon: 0 };
  /** The boss whose fight has started and is not over yet. */
  foe: BossId | null = null;
  /** He has stood before a boss. */
  faced = false;
  bet: Bet | null = null;
  /** Bets he has made, and those on a shadow that he has won. */
  bets = 0;
  betsWon = 0;
  /** He lost a bet, and the gambler has not said a word about it yet. */
  betLost = false;
  /** Gems he left with their keeper. Death does not reach them. */
  storedGems = 0;
  /** People in the village whose story he has heard to the end. */
  heard = new Set<string>();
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
    return this.ability('health');
  }

  get damage(): number {
    return this.ability('damage');
  }

  get speedMultiplier(): number {
    return this.ability('speed');
  }

  /** What an ability gives at his level (see ABILITY_LEVELS). */
  private ability(ability: AbilityId): number {
    return ABILITY_LEVELS[ability][this.abilities[ability] - 1]!;
  }

  /** What a skill does at his level (see SKILLS), or undefined as long as nobody has taught him. */
  skill(skill: SkillId): number | undefined {
    return SKILLS[skill].levels[this.skills[skill] - 1];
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
    return LEVEL_ORDER.some((level) => LEVEL_REWARD[level] === ability && this.cleared.has(level));
  }

  /**
   * Remember the money he brings into a stage. Not in the village: he shops there, and would get
   * the price back while keeping the upgrade.
   *
   * Who starts at a later stage by Level Select knows what the villagers of those before it teach.
   *
   * A bet is lost here, too. One on a shadow: back in the village without having beaten any, or
   * anywhere once he ran from one. One on a stage: wherever he goes after he was in it, or if he
   * starts it again. Returns the coins that cost him.
   */
  enterLevel(level: string): number {
    const before = this.allOpen ? LEVEL_ORDER.length : LEVEL_ORDER.indexOf(level as LevelId);
    for (const earlier of LEVEL_ORDER.slice(0, Math.max(0, before))) this.learnFrom(earlier);
    const home = level === 'hub';
    this.purse = home ? null : { coins: this.coins, gems: this.gems };
    if (!home) this.tried.add(level as LevelId);
    const { bet } = this;
    if (!bet || bet.times) return 0;
    if (bet.begun || (bet.out && home && !bet.stage)) {
      this.bet = null;
      this.betLost = true;
      return bet.coins;
    }
    bet.out ||= !home;
    bet.begun = level === bet.stage;
    return 0;
  }

  /**
   * He restarts the stage or leaves it by the menu, so what he picked up there is gone, or he could
   * collect it again and again. Who walks out by the cage or the portal keeps it.
   */
  abandonLevel(): void {
    if (this.purse) ({ coins: this.coins, gems: this.gems } = this.purse);
  }

  /** Boss beaten, captive freed: his shop opens, and he teaches its skill. Returns the shop, if any. */
  clearLevel(level: LevelId): AbilityId | undefined {
    if (this.cleared.has(level)) return undefined;
    this.cleared.add(level);
    this.learnFrom(level);
    if (this.bet?.stage === level) this.bet.times = 1; // still his first try, or the bet were gone
    return LEVEL_REWARD[level];
  }

  /** Coins for the next level of an ability. Undefined at the last one. */
  coinPrice(ability: AbilityId): number | undefined {
    return COIN_PRICES[this.abilities[ability] - 1];
  }

  /** +1 level of an ability for coins. */
  buyWithCoins(ability: AbilityId): boolean {
    const price = this.coinPrice(ability);
    if (price === undefined || this.coins < price) return false;
    const { maxHp } = this;
    this.coins -= price;
    this.abilities[ability] += 1;
    this.heal(this.maxHp - maxHp);
    return true;
  }

  /** Gems for the next level of a skill. Undefined if there is none, or nobody has taught him. */
  gemPrice(skill: SkillId): number | undefined {
    return SKILLS[skill].gems[this.skills[skill] - 1];
  }

  /** +1 level of a skill for gems. */
  buyWithGems(skill: SkillId): boolean {
    const price = this.gemPrice(skill);
    if (price === undefined || this.gems < price) return false;
    this.gems -= price;
    this.skills[skill] += 1;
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

  /**
   * The stage the gambler bets a gem on: the one after the last son beaten, as long as the hero has
   * not been in it. Not the Keep, because the run ends there.
   */
  get dare(): LevelId | undefined {
    const last = this.shadows.at(-1);
    const next = last && LEVEL_ORDER[LEVEL_ORDER.indexOf(last) + 1];
    return next && next !== 'keep' && !this.tried.has(next) ? next : undefined;
  }

  /** The gambler takes all the coins: on beating a shadow, or on the stage that is his `dare`. */
  placeBet(stage?: LevelId): boolean {
    if (this.bet || this.coins === 0 || this.shadows.length === 0) return false;
    if (stage && stage !== this.dare) return false;
    this.bet = { coins: this.coins, stage, times: 0, out: false, begun: false };
    this.coins = 0;
    this.bets += 1;
    this.betLost = false;
    return true;
  }

  /** A shadow wakes: who runs from it now loses his bet on it. */
  faceShadow(): void {
    if (this.bet && !this.bet.stage) this.bet.begun = true;
  }

  /** The shadow in this level is beaten. Returns what the gambler owes for it; the first one counts. */
  beatShadow(level: LevelId): number {
    if (!this.bet || this.bet.stage || this.bet.times) return 0;
    this.bet.times = WAGER[level] ?? 0;
    return this.bet.coins * this.bet.times;
  }

  /** The gambler pays what he owes. Returns the bet that was won, if there was one. */
  collectBet(): Bet | null {
    const { bet } = this;
    if (!bet?.times) return null;
    this.coins += bet.coins * bet.times;
    if (bet.stage) this.gems += 1;
    else this.betsWon += 1;
    this.bet = null;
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

  /**
   * Death: lose the gems and 90% of the coins; powers and progress stay. He gets his health back when
   * he wakes in the village (GameScene), not while he dies.
   */
  die(): { kept: number; lost: number } {
    const kept = Math.floor(this.coins * BANK_SHARE);
    const lost = this.coins - kept;
    this.deaths += 1;
    if (this.foe) this.deathsTo[this.foe] += 1;
    this.foe = null;
    this.coins = kept;
    this.gems = 0;
    this.purse = null; // the loss is final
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
    this.heard.clear();
    this.abilities = { speed: 1, damage: 1, health: 1 };
    this.skills = { dash: 0, attackSpeed: 0, invulnerability: 0 };
    this.cleared.clear();
    this.tried.clear();
    this.hp = this.maxHp;
  }

  /** U on Level Select: open everything; each press toggles invincibility. */
  toggleJudgeMode(): void {
    this.allOpen = true;
    this.invincible = !this.invincible;
    this.hp = this.maxHp;
  }

  /** The villager of this level teaches him the skill of his shop. Upgrades he has stay. */
  private learnFrom(level: LevelId): void {
    const shop = LEVEL_REWARD[level];
    if (shop) this.skills[SHOP_SKILL[shop]] ||= 1;
  }
}

export const run = new RunState();
