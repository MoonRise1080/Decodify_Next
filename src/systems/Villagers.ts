import { HUB } from '@/config/hub';
import { WAGER, type LevelId } from '@/config/run';
import { STORY } from '@/content/story';
import type { CreatureId } from '@/core/creatures';
import { fillIn } from '@/systems/BossLines';
import type { RunState } from '@/systems/RunState';

/** A talk, as scenes/TalkScene shows it. */
export interface Talk {
  /** What he does before he speaks. */
  deed?: string;
  says: string;
  /** The numbers behind it, line by line. */
  facts: string[];
  /** What the hero can answer, on the keys 1, 2 and so on. Without `act` he cannot: the text says why. */
  answers: { text: string; act?: () => void }[];
}

/** Someone who lives in the village. Phaser-free: systems/HubPeople puts him there. */
interface Villager {
  name: string;
  art: CreatureId;
  /** Where he stands, px, or undefined while he is not there. */
  place: (run: RunState) => number | undefined;
  /** What he says by himself when the hero comes near. */
  remark: (run: RunState) => string | undefined;
  /** Whether he answers to F. */
  talks: (run: RunState) => boolean;
  /** What he says then. The gambler pays what he owes first. */
  talk: (run: RunState) => Talk;
}

const { gambler, gemKeeper } = STORY.people;
/** What the gambler calls the son whose shadow waits in a level. */
const sons: Partial<Record<LevelId, string>> = gambler.sons;

export const VILLAGERS = {
  gambler: {
    name: gambler.name,
    art: 'gambler',
    place: (run) => (run.faced ? HUB.people.afterShops : HUB.people.beforeShops),
    remark: (run) => {
      if (!run.faced) return gambler.newcomer;
      if (run.shadows.length === 0) return gambler.doubt;
      if (!run.betLost) return undefined;
      run.betLost = false; // he says it once
      return gambler.doubt;
    },
    talks: (run) => run.shadows.length > 0,
    talk: talkToGambler,
  },
  gemKeeper: {
    name: gemKeeper.name,
    art: 'gemKeeper',
    place: (run) => (run.cleared.size > 0 ? HUB.people.beforeShops : undefined),
    remark: () => undefined,
    talks: () => true,
    talk: talkToGemKeeper,
  },
} satisfies Record<string, Villager>;

export type VillagerId = keyof typeof VILLAGERS;

function talkToGambler(run: RunState): Talk {
  const paid = run.collectBet();
  const { bet, coins } = run;
  const stake = bet?.coins ?? coins;
  const facts = run.shadows.map((level) => {
    const times = WAGER[level]!;
    const sum = stake
      ? `${times} x ${stake} = ${amount(times * stake, 'coin')}`
      : `${times} x your coins`;
    return `${sum} for ${sons[level]}`;
  });
  if (bet) return { says: gambler.waiting, facts, answers: [] };

  facts.push(gambler.rule);
  const deed = paid ? `He pays you ${amount(paid.coins * paid.times, 'coin')}.` : undefined;
  let says: string = fillIn(gambler.offer, WAGER.ghat!);
  if (paid && run.betsWon === 1) says = fillIn(gambler.paid, paid.times);
  else if (run.bets) says = gambler.again.replace('{rates}', rates(run));
  const answer = coins
    ? { text: `Bet all your ${amount(coins, 'coin')}`, act: () => run.placeBet() }
    : { text: 'You have no coins to bet' };
  return { deed, says, facts, answers: [answer] };
}

function talkToGemKeeper(run: RunState): Talk {
  const { gems, storedGems } = run;
  return {
    says: gemKeeper.talk,
    facts: [`You carry ${amount(gems, 'gem')}. He holds ${amount(storedGems, 'gem')}.`],
    answers: [
      gems
        ? { text: 'Leave all your gems with him', act: () => run.storeGems() }
        : { text: 'You have no gems to leave' },
      storedGems
        ? { text: 'Take all your gems back', act: () => run.takeGems() }
        : { text: 'He has no gems of yours' },
    ],
  };
}

/** "two times for the youngest, three times for the middle one and four times for the eldest" */
function rates(run: RunState): string {
  const each = run.shadows.map((level) => fillIn(`{n} times for ${sons[level]}`, WAGER[level]!));
  const last = each.pop() ?? '';
  return each.length ? `${each.join(', ')} and ${last}` : last;
}

function amount(count: number, what: 'coin' | 'gem'): string {
  return `${count} ${what}${count === 1 ? '' : 's'}`;
}
