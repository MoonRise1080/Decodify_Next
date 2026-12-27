import { describe, expect, it } from 'vitest';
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

  it('grants speed, damage, then a big health boost and opens shops', () => {
    const run = new RunState();
    expect(run.isShopOpen('speed')).toBe(false);
    expect(run.clearLevel('ghat')).toBe('speed');
    expect(run.abilities.speed).toBe(2);
    expect(run.isShopOpen('speed')).toBe(true);
    run.clearLevel('grove');
    expect(run.abilities.damage).toBe(2);
    const hpBefore = run.maxHp;
    run.clearLevel('thicket');
    expect(run.maxHp).toBeGreaterThanOrEqual(hpBefore + 6);
    expect(run.hp).toBe(run.maxHp);
  });

  it('coins give +1, gems give +2', () => {
    const run = new RunState();
    run.coins = 100;
    run.gems = 1;
    expect(run.buyWithCoins('speed')).toBe(true);
    expect(run.abilities.speed).toBe(2);
    expect(run.buyWithGems('damage')).toBe(true);
    expect(run.abilities.damage).toBe(3);
    expect(run.buyWithGems('damage')).toBe(false);
  });

  it('refuses purchases it cannot afford', () => {
    const run = new RunState();
    expect(run.buyWithCoins('health')).toBe(false);
    expect(run.abilities.health).toBe(1);
  });

  it('death costs gems and 90% of coins but keeps powers, portals and shops', () => {
    const run = new RunState();
    run.coins = 95;
    run.gems = 3;
    run.clearLevel('ghat');
    run.clearLevel('grove');
    const result = run.die();
    expect(result).toEqual({ kept: 9, lost: 86 });
    expect(run.coins).toBe(9);
    expect(run.gems).toBe(0);
    expect(run.abilities).toEqual({ speed: 2, damage: 2, health: 1 });
    expect(run.isPortalOpen('thicket')).toBe(true);
    expect(run.isShopOpen('speed')).toBe(true);
    expect(run.isShopOpen('damage')).toBe(true);
    expect(run.hp).toBe(run.maxHp);

    // Only a fresh game wipes them.
    run.reset();
    expect(run.abilities).toEqual({ speed: 1, damage: 1, health: 1 });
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
    expect(run.takeDamage(99)).toBe(false);
    expect(run.hp).toBe(run.maxHp);
    run.die();
    expect(run.isPortalOpen('keep')).toBe(true);
    run.toggleJudgeMode();
    expect(run.invincible).toBe(false);
    expect(run.takeDamage(99)).toBe(true);
  });
});
