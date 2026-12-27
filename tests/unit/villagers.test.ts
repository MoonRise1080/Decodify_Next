import { describe, expect, it } from 'vitest';
import { HUB } from '@/config/hub';
import { WAGER, type LevelId } from '@/config/run';
import { STORY } from '@/content/story';
import { RunState } from '@/systems/RunState';
import { VILLAGERS } from '@/systems/Villagers';

const { gambler, gemKeeper } = VILLAGERS;
const lines = STORY.people.gambler;
const { beforeShops, afterShops } = HUB.people;

/** A run in which these levels are cleared, with some coins, back in the village. */
function runAfter(levels: LevelId[], coins = 40): RunState {
  const run = new RunState();
  for (const level of levels) {
    run.face('son1');
    run.clearLevel(level);
  }
  run.coins = coins;
  run.enterLevel('hub');
  return run;
}

/** The same, and the gambler has taken the bet. */
function runWithBet(levels: LevelId[] = ['ghat'], coins = 40): RunState {
  const run = runAfter(levels, coins);
  gambler.talk(run).answers[0]!.act!();
  return run;
}

describe('a bet with the gambler', () => {
  it('takes all the coins, once, and only if there are coins and a shadow to beat', () => {
    expect(runAfter([]).placeBet()).toBe(false);
    expect(runAfter(['ghat'], 0).placeBet()).toBe(false);
    const run = runWithBet();
    expect(run.coins).toBe(0);
    run.coins = 5;
    expect(run.placeBet()).toBe(false);
    expect([run.coins, run.bet?.coins]).toEqual([5, 40]);
  });

  it.each([
    ['ghat', 80],
    ['grove', 120],
    ['thicket', 160],
  ] as [LevelId, number][])('pays for the shadow in %s', (level, prize) => {
    const run = runWithBet(['ghat', 'grove', 'thicket']);
    run.enterLevel(level);
    run.faceShadow();
    expect(run.beatShadow(level)).toBe(prize);
    expect(run.enterLevel('hub')).toBe(0);
    expect(run.coins).toBe(0); // he pays when the hero comes to him
    gambler.talk(run);
    expect(run.coins).toBe(prize);
    gambler.talk(run);
    expect(run.coins).toBe(prize);
  });

  it('counts the first shadow only, and is won whatever happens after it', () => {
    const run = runWithBet(['ghat', 'grove']);
    run.enterLevel('ghat');
    run.faceShadow();
    run.beatShadow('ghat');
    run.abandonLevel();
    expect(run.enterLevel('grove')).toBe(0);
    expect(run.beatShadow('grove')).toBe(0);
    run.die();
    expect(run.enterLevel('hub')).toBe(0);
    expect(run.collectBet()).toMatchObject({ coins: 40, times: 2 });
    expect(run.coins).toBe(80);
  });

  it('is lost when he comes back without a beaten shadow, fight or not', () => {
    const run = runWithBet();
    run.enterLevel('ghat');
    expect(run.enterLevel('hub')).toBe(40);
    expect([run.bet, run.coins]).toEqual([null, 0]);

    const dead = runWithBet();
    dead.enterLevel('ghat');
    dead.faceShadow();
    dead.die();
    expect(dead.enterLevel('hub')).toBe(40);
  });

  it('is lost when he runs from a shadow, but not when he restarts before it wakes', () => {
    const run = runWithBet();
    run.enterLevel('ghat');
    run.abandonLevel();
    expect(run.enterLevel('ghat')).toBe(0);
    run.faceShadow();
    run.abandonLevel();
    expect(run.enterLevel('ghat')).toBe(40);
    expect(run.coins).toBe(0);
  });

  it('stays on while he is still in the village', () => {
    const run = runWithBet();
    expect(run.enterLevel('hub')).toBe(0);
    expect(run.bet?.coins).toBe(40);
  });

  it('is gone in a fresh game', () => {
    const run = runWithBet();
    run.reset();
    expect(run.bet).toBeNull();
    expect(gambler.remark(run)).toBe(lines.newcomer);
  });
});

describe('the gambler', () => {
  it('waits before the shops until the hero has faced a boss, then after them', () => {
    const run = new RunState();
    run.die(); // on the way there
    expect(gambler.place(run)).toBe(beforeShops);
    expect(gambler.remark(run)).toBe(lines.newcomer);
    expect(gambler.talks(run)).toBe(false);

    run.face('son1');
    run.die();
    expect(gambler.place(run)).toBe(afterShops);
    expect(gambler.remark(run)).toBe(lines.doubt);
    expect(gambler.talks(run)).toBe(false);
  });

  it('offers a bet once the first son is beaten, for all the coins', () => {
    const run = runAfter(['ghat']);
    expect(gambler.place(run)).toBe(afterShops);
    expect(gambler.remark(run)).toBeUndefined();
    const { deed, says, facts, answers } = gambler.talk(run);
    expect(deed).toBeUndefined();
    expect(says).toBe(lines.offer.replace('{n}', 'two'));
    expect(facts).toEqual(['2 x 40 = 80 coins for the youngest', lines.rule]);
    expect(answers[0]!.text).toBe('Bet all your 40 coins');
    answers[0]!.act!();
    expect(gambler.talk(run)).toMatchObject({ says: lines.waiting, answers: [] });
  });

  it('takes no bet from a hero without coins', () => {
    const { facts, answers } = gambler.talk(runAfter(['ghat'], 0));
    expect(facts[0]).toBe('2 x your coins for the youngest');
    expect(answers[0]!.act).toBeUndefined();
  });

  it('is surprised by the first bet he loses, and used to it later', () => {
    const run = runWithBet();
    const win = () => {
      run.enterLevel('ghat');
      run.beatShadow('ghat');
      run.enterLevel('hub');
    };
    win();
    const first = gambler.talk(run);
    expect(first.says).toBe(lines.paid.replace('{N}', 'Two'));
    expect(first.deed).toBe('He pays you 80 coins.');
    first.answers[0]!.act!();
    win();
    const second = gambler.talk(run);
    expect(second.deed).toBe('He pays you 160 coins.');
    expect(second.says).toBe(lines.again.replace('{rates}', 'two times for the youngest'));
  });

  it('mocks a lost bet once, and then knows the hero', () => {
    const run = runWithBet();
    run.enterLevel('ghat');
    run.enterLevel('hub');
    expect(gambler.remark(run)).toBe(lines.doubt);
    expect(gambler.remark(run)).toBeUndefined();
    run.coins = 1;
    expect(gambler.talk(run).says).toMatch(/^Yo warrior/);
    expect(gambler.talk(run).answers[0]!.text).toBe('Bet all your 1 coin');
  });

  it('names what he pays for every son that is beaten', () => {
    const said = (levels: LevelId[]) => {
      const run = runWithBet(levels);
      run.enterLevel('ghat');
      run.enterLevel('hub');
      return gambler.talk(run).says;
    };
    expect(said(['ghat', 'grove'])).toContain(
      'you get two times for the youngest and three times for the middle one, all or nothing',
    );
    expect(said(['ghat', 'grove', 'thicket'])).toContain(
      'two times for the youngest, three times for the middle one and four times for the eldest,',
    );
  });

  it('leaves no placeholder in what he says', () => {
    const run = runAfter(['ghat', 'grove', 'thicket']);
    const heard = [gambler.talk(run).says];
    for (let i = 0; i < 3; i++) {
      run.placeBet();
      heard.push(gambler.talk(run).says);
      run.enterLevel('thicket');
      run.beatShadow('thicket');
      run.enterLevel('hub');
      heard.push(gambler.talk(run).says);
    }
    expect(heard).toHaveLength(7);
    for (const line of heard) expect(line).not.toMatch(/[{}]|undefined/);
  });

  it('knows a name for every shadow he takes bets on', () => {
    expect(Object.keys(lines.sons)).toEqual(Object.keys(WAGER));
  });
});

describe('the gem keeper', () => {
  it('comes once the first son is beaten, to the place the gambler has left', () => {
    const run = new RunState();
    run.face('son1');
    expect(gemKeeper.place(run)).toBeUndefined();
    expect(gemKeeper.place(runAfter(['ghat']))).toBe(beforeShops);
    expect(gambler.place(runAfter(['ghat']))).not.toBe(beforeShops);
  });

  it('takes the gems and gives them back, and does nothing else', () => {
    const run = runAfter(['ghat']);
    run.gems = 2;
    const [leave, take] = gemKeeper.talk(run).answers;
    expect(take!.act).toBeUndefined();
    leave!.act!();
    expect(run.gems).toBe(0);
    const later = gemKeeper.talk(run);
    expect(later.facts).toEqual(['You carry 0 gems. He holds 2 gems.']);
    expect(later.answers[0]!.act).toBeUndefined();
    later.answers[1]!.act!();
    expect([run.gems, run.storedGems, run.coins]).toEqual([2, 0, 40]);
  });
});

describe('the places in the village', () => {
  it('are clear of the shops, the portals and the hero who wakes', () => {
    const reach = 30 + 9; // half the trigger and half the hero
    for (const x of Object.values(HUB.people)) {
      for (const shop of Object.values(HUB.shops)) {
        expect(Math.abs(x - shop.x)).toBeGreaterThan(reach + shop.halfWidth * 0.7);
      }
      for (const portal of HUB.portals) expect(Math.abs(x - portal)).toBeGreaterThan(reach + 32);
      expect(Math.abs(x - HUB.wakeX)).toBeGreaterThan(reach);
    }
  });
});
