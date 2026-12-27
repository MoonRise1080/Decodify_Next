import { describe, expect, it } from 'vitest';
import { HUB } from '@/config/hub';
import { LEVEL_ORDER, WAGER, type LevelId } from '@/config/run';
import { STORY } from '@/content/story';
import { RunState } from '@/systems/RunState';
import {
  drawVisitors,
  PEOPLE,
  VILLAGERS,
  VISITORS,
  whoIsThere,
  type VisitorId,
} from '@/systems/Villagers';

const { gambler, gemKeeper } = VILLAGERS;
const lines = STORY.people.gambler;
/** What he adds to an offer while the Pale Grove is still ahead. */
const dareGrove = ` ${lines.dare.replace('{stage}', 'the Pale Grove')}`;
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

describe('a bet on the next stage', () => {
  /** The first son is beaten, and all the coins are on the Pale Grove. */
  function runWithDare(): RunState {
    const run = runAfter(['ghat']);
    gambler.talk(run).answers[1]!.act!();
    return run;
  }

  it('gives the coins back and a gem for clearing it on the first try', () => {
    const run = runWithDare();
    expect([run.coins, run.bet]).toMatchObject([0, { coins: 40, stage: 'grove' }]);
    expect(gambler.talk(run)).toEqual({
      says: lines.waitingForStage.replace('{stage}', 'the Pale Grove'),
      facts: ['40 coins + 1 gem for the Pale Grove, on the first try'],
      answers: [],
    });

    expect(run.enterLevel('grove')).toBe(0);
    run.clearLevel('grove');
    expect(run.enterLevel('hub')).toBe(0);
    expect([run.coins, run.gems]).toEqual([0, 0]); // he pays when the hero comes to him
    const { deed, says } = gambler.talk(run);
    expect(deed).toBe('He pays you 40 coins and a gem.');
    expect(says).toBe(`${lines.paidGem}${dareGrove.replace('Pale Grove', 'Black Thicket')}`);
    gambler.talk(run);
    expect([run.coins, run.gems, run.bet]).toEqual([40, 1, null]);
  });

  it('keeps what is won through a death', () => {
    const run = runWithDare();
    run.enterLevel('grove');
    run.clearLevel('grove');
    run.enterLevel('hub');
    run.enterLevel('thicket');
    run.die();
    expect(run.enterLevel('hub')).toBe(0);
    gambler.talk(run);
    expect([run.coins, run.gems]).toEqual([40, 1]);
  });

  it('is lost by dying, leaving or starting over there', () => {
    const ways: [string, (run: RunState) => void][] = [
      ['hub', (run) => run.die()],
      ['hub', (run) => run.abandonLevel()],
      ['grove', (run) => run.abandonLevel()],
    ];
    for (const [next, end] of ways) {
      const run = runWithDare();
      run.enterLevel('grove');
      end(run);
      expect(run.enterLevel(next)).toBe(40);
      expect([run.bet, run.coins, run.betLost]).toEqual([null, 0, true]);
      run.clearLevel('grove');
      expect(run.collectBet()).toBeNull();
    }
  });

  it('is not touched by what he does in other stages, nor won there', () => {
    const run = runWithDare();
    run.enterLevel('ghat');
    run.faceShadow();
    expect(run.beatShadow('ghat')).toBe(0);
    expect(run.enterLevel('hub')).toBe(0);
    run.enterLevel('ghat');
    run.die();
    expect(run.enterLevel('hub')).toBe(0);
    expect(run.collectBet()).toBeNull();
    run.enterLevel('grove');
    run.clearLevel('grove');
    expect(run.collectBet()).toMatchObject({ coins: 40, stage: 'grove', times: 1 });
  });

  it('is offered for a stage he has never been in, and not for the Keep', () => {
    const run = new RunState();
    expect(run.dare).toBeUndefined();
    run.enterLevel('ghat');
    expect(run.dare).toBeUndefined();
    run.clearLevel('ghat');
    expect(run.dare).toBe('grove');

    run.enterLevel('grove');
    run.enterLevel('hub');
    expect(run.dare).toBeUndefined();
    run.coins = 40;
    expect(run.placeBet('grove')).toBe(false);
    expect(gambler.talk(run).says).toBe(lines.offer.replace('{n}', 'two'));
    expect(gambler.talk(run).answers).toHaveLength(1);

    run.clearLevel('grove');
    expect(run.dare).toBe('thicket');
    run.clearLevel('thicket');
    expect(run.dare).toBeUndefined();
    run.reset();
    run.clearLevel('ghat');
    expect(run.dare).toBe('grove');
  });

  it('is on the stage after the last one beaten for who starts later by Level Select', () => {
    const run = new RunState();
    run.enterLevel('grove');
    run.clearLevel('grove');
    expect(run.dare).toBe('thicket');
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
    expect(says).toBe(lines.offer.replace('{n}', 'two') + dareGrove);
    expect(facts).toEqual([
      '2 x 40 = 80 coins for the youngest',
      '40 coins + 1 gem for the Pale Grove, on the first try',
      lines.rule,
    ]);
    expect(answers.map(({ text }) => text)).toEqual([
      'Bet all your 40 coins on a shadow',
      'Bet all your 40 coins on the Pale Grove',
    ]);
    answers[0]!.act!();
    expect(gambler.talk(run)).toMatchObject({ says: lines.waiting, answers: [] });
  });

  it('takes no bet from a hero without coins', () => {
    const { facts, answers } = gambler.talk(runAfter(['ghat'], 0));
    expect(facts.slice(0, 2)).toEqual([
      '2 x your coins for the youngest',
      'Your coins + 1 gem for the Pale Grove, on the first try',
    ]);
    expect(answers).toEqual([{ text: 'You have no coins to bet' }]);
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
    expect(first.says).toBe(lines.paid.replace('{N}', 'Two') + dareGrove);
    expect(first.deed).toBe('He pays you 80 coins.');
    first.answers[0]!.act!();
    win();
    const second = gambler.talk(run);
    expect(second.deed).toBe('He pays you 160 coins.');
    expect(second.says).toBe(
      lines.again.replace('{rates}', 'two times for the youngest') + dareGrove,
    );
  });

  it('mocks a lost bet once, and then knows the hero', () => {
    const run = runWithBet();
    run.enterLevel('ghat');
    run.enterLevel('hub');
    expect(gambler.remark(run)).toBe(lines.doubt);
    expect(gambler.remark(run)).toBeUndefined();
    run.coins = 1;
    expect(gambler.talk(run).says).toMatch(/^Yo warrior/);
    expect(gambler.talk(run).answers[0]!.text).toBe('Bet all your 1 coin on a shadow');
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

  it('knows a name for every shadow and every stage he takes bets on', () => {
    expect(Object.keys(lines.sons)).toEqual(Object.keys(WAGER));
    expect(Object.keys(lines.stages)).toEqual(LEVEL_ORDER.slice(1, -1));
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

const { guide, storyteller, watcher, gravedigger } = VILLAGERS;
const SONS: LevelId[] = ['ghat', 'grove', 'thicket'];

describe('those who only tell', () => {
  it('speak of the stage that lies ahead', () => {
    const tales = STORY.people;
    LEVEL_ORDER.forEach((stage, sons) => {
      const run = runAfter(SONS.slice(0, sons));
      expect(storyteller.remark(run)).toBe(tales.storyteller.says[stage]);
      expect(storyteller.story(run)).toBe(tales.storyteller.tells[stage]);
      expect(watcher.story(run)).toBe(tales.watcher.tells[stage]);
      expect(guide.remark(run)).toBe(tales.guide.says[stage]);
      expect(guide.story(run)).toBe(tales.guide.tells); // the keys do not change
    });
  });

  it('leave the watcher beside the newest open portal', () => {
    LEVEL_ORDER.forEach((_, sons) => {
      const x = watcher.place(runAfter(SONS.slice(0, sons)));
      const gaps = HUB.portals.map((portal) => Math.abs(portal - x));
      expect(Math.min(...gaps)).toBe(gaps[sons]);
    });
  });

  it('let the gravedigger count every death, and who caused it', () => {
    const run = new RunState();
    const { noDeaths, tells, keeper } = STORY.people.gravedigger;
    expect(gravedigger.story(run)).toEqual([noDeaths, ...tells]);
    expect(gravedigger.remark(run)).toContain('No grave for you yet');

    run.die();
    expect(gravedigger.story(run)[0]).toBe(
      'Let me see my notes. You fell once to everything else out there.',
    );
    for (const boss of ['son1', 'son1', 'son2'] as const) {
      run.face(boss);
      run.die();
    }
    expect(gravedigger.story(run)[0]).toBe(
      'Let me see my notes. You fell twice to the youngest, once to the middle one and once to everything else out there.',
    );
    expect(gravedigger.remark(run)).toMatch(/four/i);
    expect(gravedigger.story(run)).not.toContain(keeper);
    run.clearLevel('ghat');
    expect(gravedigger.story(run)).toContain(keeper);
  });

  it('say nothing that is too long for the box over their heads, or has a gap in it', () => {
    for (const sons of [0, 1, 2, 3]) {
      const run = runAfter(SONS.slice(0, sons));
      for (let deaths = 0; deaths < 14; deaths++, run.die()) {
        for (const { remark, story } of Object.values(PEOPLE)) {
          if (!story) continue;
          const [first, ...others] = story(run);
          const pages = remark === gravedigger.remark ? others : [first!, ...others];
          expect(remark(run)!.length).toBeLessThanOrEqual(80);
          for (const page of pages) expect(page.length, page).toBeLessThanOrEqual(120);
          for (const text of [remark(run)!, first!, ...others]) {
            expect(text).not.toMatch(/[{}]|undefined/);
          }
        }
      }
    }
  });
});

describe('the visitors', () => {
  const ids = (run: RunState) => drawVisitors(run).map(({ id }) => id);

  it('grow in number with every son, up to three, and nobody comes too early', () => {
    for (const [sons, most] of [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 3],
    ] as const) {
      const run = runAfter(SONS.slice(0, sons));
      const seen = new Set<string>();
      for (let i = 0; i < 200; i++) {
        const there = drawVisitors(run);
        expect(there).toHaveLength(most);
        expect(new Set(there.map(({ id }) => id)).size).toBe(most);
        expect(new Set(there.map(({ x }) => x)).size).toBe(most); // each in a place of his own
        for (const { id, x } of there) {
          expect((VISITORS[id as VisitorId].places as readonly number[]).includes(x)).toBe(true);
          seen.add(id);
        }
      }
      const expected = Object.entries(VISITORS).filter(([, { from }]) => from <= sons);
      expect([...seen].sort()).toEqual(expected.map(([id]) => id).sort());
    }
  });

  it('come back only when he has heard everyone else, until a fresh game', () => {
    const run = runAfter(SONS);
    const everyone = Object.keys(VISITORS);
    for (const id of everyone.slice(0, 4)) run.heard.add(id);
    expect(ids(run).sort()).toEqual(everyone.slice(4).sort());
    for (const id of everyone.slice(4)) run.heard.add(id);
    expect(ids(run)).toHaveLength(3);
    run.die();
    expect(run.heard.size).toBe(everyone.length);
    run.reset();
    expect(run.heard.size).toBe(0);
  });

  it('are all let in when the judges open the village', () => {
    const run = new RunState();
    run.toggleJudgeMode();
    expect(ids(run)).toHaveLength(3);
    for (const id of ['elder', 'dancer', 'woodcutter', 'bookkeeper']) run.heard.add(id);
    expect(ids(run).sort()).toEqual(['cook', 'idler', 'stableboy']);
  });
});

describe('the places in the village', () => {
  const { visitors } = HUB.people;
  const places = [
    ...Object.values(HUB.people).filter((place) => typeof place === 'number'),
    ...Object.values(HUB.people.watcher),
    ...Object.values(visitors).flat(),
  ];

  it('are clear of the shops, the portals and the hero who wakes', () => {
    const reach = 30 + 9; // half the trigger and half the hero
    for (const x of places) {
      for (const shop of Object.values(HUB.shops)) {
        expect(Math.abs(x - shop.x)).toBeGreaterThan(reach + shop.halfWidth * 0.7);
      }
      for (const portal of HUB.portals) expect(Math.abs(x - portal)).toBeGreaterThan(reach + 32);
      expect(Math.abs(x - HUB.wakeX)).toBeGreaterThan(reach);
    }
  });

  it('leave room between any two people', () => {
    const sorted = [...places].sort((a, b) => a - b);
    // Only one place of the watcher is taken at a time.
    const others = sorted.filter((x) => !Object.values<number>(HUB.people.watcher).includes(x));
    for (const [i, x] of others.slice(1).entries())
      expect(x - others[i]!).toBeGreaterThanOrEqual(55);
    const run = runAfter(SONS);
    run.face('son1');
    const there = whoIsThere(run).map(({ x }) => x);
    expect(there).toHaveLength(7 + 3);
    expect(new Set(there).size).toBe(there.length);
  });
});
