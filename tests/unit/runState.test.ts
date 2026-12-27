import { describe, expect, it } from 'vitest';
import { ABILITY_LEVELS, COIN_PRICES, SKILLS, type SkillId } from '@/config/run';
import { RunState } from '@/systems/RunState';

describe('RunState', () => {
  it('opens portals in order as levels are cleared', () => {
    const run = new RunState();
    expect(run.isPortalOpen('ghat')).toBe(true);
    expect(run.isPortalOpen('grove')).toBe(false);
    run.clearLevel('ghat');
    expect(run.isPortalOpen('grove')).toBe(true);
    expect(run.isPortalOpen('keep')).toBe(false);
    run.clearLevel('grove');
    run.clearLevel('thicket');
    expect(run.isPortalOpen('keep')).toBe(true);
  });

  it('opens the shop of whoever is rescued, who teaches a skill and raises nothing', () => {
    const run = new RunState();
    expect(run.isShopOpen('speed')).toBe(false);
    expect(run.skill('dash')).toBeUndefined();
    expect(run.clearLevel('ghat')).toBe('speed');
    expect(run.isShopOpen('speed')).toBe(true);
    expect(run.skill('dash')).toBe(1500);
    expect(run.skill('attackSpeed')).toBeUndefined();
    expect(run.clearLevel('ghat')).toBeUndefined();

    expect(run.clearLevel('grove')).toBe('damage');
    expect(run.skill('attackSpeed')).toBe(1.08);
    expect(run.clearLevel('thicket')).toBe('health');
    expect(run.skill('invulnerability')).toBe(1500);
    expect(run.clearLevel('keep')).toBeUndefined();
    expect(run.abilities).toEqual({ speed: 1, damage: 1, health: 1 });
  });

  it('sells levels for coins', () => {
    const run = new RunState();
    run.coins = 8 + 9 + 7;
    expect(run.buyWithCoins('health')).toBe(true);
    expect([run.abilities.health, run.maxHp, run.hp, run.coins]).toEqual([2, 7, 7, 16]);
    run.takeDamage(4);
    expect(run.buyWithCoins('health')).toBe(true);
    expect([run.maxHp, run.hp]).toEqual([8, 4]);
    expect(run.buyWithCoins('speed')).toBe(false);
    expect(run.abilities.speed).toBe(1);
  });

  it('raises an ability up to its last level, each for a little more', () => {
    const run = new RunState();
    run.coins = 9999;
    const spent: number[] = [];
    const seen = [[run.speedMultiplier, run.damage, run.maxHp]];
    while (run.coinPrice('speed')) {
      const { coins } = run;
      for (const ability of ['speed', 'damage', 'health'] as const) {
        expect(run.buyWithCoins(ability)).toBe(true);
      }
      spent.push((coins - run.coins) / 3);
      seen.push([run.speedMultiplier, run.damage, run.maxHp]);
    }
    expect(spent).toEqual(COIN_PRICES);
    expect([spent[0], spent.at(-1)]).toEqual([8, 60]);
    expect(run.abilities).toEqual({ speed: 15, damage: 15, health: 15 });
    expect(run.buyWithCoins('damage')).toBe(false);

    const { speed, damage, health } = ABILITY_LEVELS;
    expect(seen).toEqual(speed.map((times, i) => [times, damage[i], health[i]]));
    for (const [i, level] of seen.slice(1).entries()) {
      level.forEach((value, k) => expect(value).toBeGreaterThan(seen[i]![k]!));
    }
    // A mimic has 5 health (Creatures.ts), so only at the last level one quick attack kills it.
    expect(run.damage).toBeGreaterThanOrEqual(5);
    expect(damage.at(-2)).toBeLessThan(5);
    expect(run.hp).toBe(20);
  });

  it('sells the skills he knows for gems, each level at its price', () => {
    const run = new RunState();
    run.gems = 99;
    expect(run.buyWithGems('dash')).toBe(false); // nobody has taught him
    for (const level of ['ghat', 'grove', 'thicket'] as const) run.clearLevel(level);
    run.gems = 0;
    expect(run.buyWithGems('dash')).toBe(false);

    for (const [skill, prices] of [
      ['dash', [1, 2, 3]],
      ['attackSpeed', [2, 4, 6]],
      ['invulnerability', [3, 6, 9]],
    ] as [SkillId, number[]][]) {
      const { levels } = SKILLS[skill];
      expect(levels).toHaveLength(prices.length + 1);
      prices.forEach((price, i) => {
        run.gems = price - 1;
        expect(run.buyWithGems(skill)).toBe(false);
        expect(run.skill(skill)).toBe(levels[i]);
        run.gems = price + 1;
        expect(run.buyWithGems(skill)).toBe(true);
        expect([run.skill(skill), run.gems]).toEqual([levels[i + 1], 1]);
      });
      run.gems = 99;
      expect(run.gemPrice(skill)).toBeUndefined();
      expect(run.buyWithGems(skill)).toBe(false);
      expect(run.gems).toBe(99);
    }
  });

  it('teaches whoever starts at a later stage what the stages before it teach', () => {
    const run = new RunState();
    run.enterLevel('hub');
    run.enterLevel('ghat');
    expect(run.skills).toEqual({ dash: 0, attackSpeed: 0, invulnerability: 0 });
    run.enterLevel('thicket');
    expect(run.skills).toEqual({ dash: 1, attackSpeed: 1, invulnerability: 0 });

    // His upgrades stay, wherever he goes and whoever he rescues.
    run.gems = 1;
    run.buyWithGems('dash');
    run.enterLevel('keep');
    run.clearLevel('ghat');
    expect(run.skills).toEqual({ dash: 2, attackSpeed: 1, invulnerability: 1 });
  });

  it('death costs gems and 90% of coins but keeps powers, portals and shops', () => {
    const run = new RunState();
    run.clearLevel('ghat');
    run.clearLevel('grove');
    run.coins = 95 + 8;
    run.gems = 3 + 1;
    run.buyWithCoins('speed');
    run.buyWithGems('dash');
    run.takeDamage(99);
    const result = run.die();
    expect(result).toEqual({ kept: 9, lost: 86 });
    expect(run.coins).toBe(9);
    expect(run.gems).toBe(0);
    expect(run.abilities).toEqual({ speed: 2, damage: 1, health: 1 });
    expect(run.skills).toEqual({ dash: 2, attackSpeed: 1, invulnerability: 0 });
    expect(run.isPortalOpen('thicket')).toBe(true);
    expect(run.isShopOpen('speed')).toBe(true);
    expect(run.isShopOpen('damage')).toBe(true);
    expect(run.hp).toBe(0); // the village heals him

    // Only a fresh game wipes them.
    run.reset();
    expect(run.abilities).toEqual({ speed: 1, damage: 1, health: 1 });
    expect(run.skills).toEqual({ dash: 0, attackSpeed: 0, invulnerability: 0 });
    expect(run.isPortalOpen('grove')).toBe(false);
  });

  it('gives up what was picked up in a stage when he restarts or leaves by the menu', () => {
    const run = new RunState();
    run.coins = 12;
    run.gems = 1;
    run.enterLevel('thicket');
    for (let i = 0; i < 2; i++) {
      run.coins += 5;
      run.gems += 1;
      run.abandonLevel();
      expect([run.coins, run.gems]).toEqual([12, 1]);
      run.enterLevel('thicket');
    }

    // Who walks out keeps it, and it counts as his own in the next stage.
    run.coins += 5;
    run.enterLevel('hub');
    run.enterLevel('ghat');
    run.coins += 3;
    run.abandonLevel();
    expect([run.coins, run.gems]).toEqual([17, 1]);
  });

  it('gives no price back in the village', () => {
    const run = new RunState();
    run.coins = 8;
    run.enterLevel('ghat');
    run.enterLevel('hub');
    expect(run.buyWithCoins('speed')).toBe(true);
    run.abandonLevel();
    expect(run.coins).toBe(0);
    expect(run.abilities.speed).toBe(2);
  });

  it('does not undo a death or a fresh game', () => {
    const run = new RunState();
    run.coins = 100;
    run.gems = 2;
    run.enterLevel('ghat');
    run.die();
    run.abandonLevel();
    expect([run.coins, run.gems]).toEqual([10, 0]);

    run.enterLevel('ghat');
    run.reset();
    run.abandonLevel();
    expect(run.coins).toBe(0);
  });

  it('keeps the gems of the hero from death, but not from a fresh game', () => {
    const run = new RunState();
    run.gems = 2;
    run.storeGems();
    run.gems = 1;
    run.storeGems();
    expect([run.gems, run.storedGems]).toEqual([0, 3]);
    run.gems = 4;
    run.die();
    run.takeGems();
    expect([run.gems, run.storedGems]).toEqual([3, 0]);

    run.storeGems();
    run.reset();
    run.takeGems();
    expect(run.gems).toBe(0);
  });

  it('remembers in which boss fight the hero died, until a fresh game', () => {
    const run = new RunState();
    run.foe = 'son1';
    run.die();
    run.die(); // on the way back, before any fight
    run.foe = 'haradhon';
    run.die();
    expect(run.deaths).toBe(3);
    expect(run.deathsTo).toEqual({ son1: 1, son2: 0, son3: 0, haradhon: 1 });
    expect(run.foe).toBeNull();

    run.foe = 'son2';
    run.reset();
    expect(run.deathsTo).toEqual({ son1: 0, son2: 0, son3: 0, haradhon: 0 });
    expect(run.foe).toBeNull();
  });

  it('judge mode opens every portal and shop and blocks damage; U again toggles invincibility', () => {
    const run = new RunState();
    run.toggleJudgeMode();
    expect(run.isPortalOpen('keep')).toBe(true);
    expect(run.isShopOpen('health')).toBe(true);
    // Every shop can sell its skill, also in a new run.
    run.reset();
    run.enterLevel('hub');
    expect(run.skills).toEqual({ dash: 1, attackSpeed: 1, invulnerability: 1 });
    expect(run.takeDamage(99)).toBe(false);
    expect(run.hp).toBe(run.maxHp);
    run.die();
    expect(run.isPortalOpen('keep')).toBe(true);
    run.toggleJudgeMode();
    expect(run.invincible).toBe(false);
    expect(run.takeDamage(99)).toBe(true);
  });
});
