import { HUB } from '@/config/hub';
import { LEVEL_ORDER, WAGER, type LevelId } from '@/config/run';
import { STORY } from '@/content/story';
import type { CreatureId } from '@/core/creatures';
import { fillIn, pickLine } from '@/systems/BossLines';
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

/** Someone in the village. Phaser-free: systems/HubPeople puts him there. */
export interface Person {
  name: string;
  art: CreatureId;
  /** What he says by himself when the hero comes near. */
  remark: (run: RunState) => string | undefined;
  /** Whether he answers to F. */
  talks: (run: RunState) => boolean;
  /**
   * What F does then: it opens a window, in which the hero can answer. The gambler pays what he owes
   * first.
   */
  talk?: (run: RunState) => Talk;
  /** Or it lets him tell something, page by page. */
  story?: (run: RunState) => readonly string[];
}

/** Someone who lives there. */
interface Villager extends Person {
  /** Where he stands, px, or undefined while he is not there. */
  place: (run: RunState) => number | undefined;
}

/** Someone who comes and goes (`drawVisitors`). */
interface Visitor extends Person {
  /** He comes once so many sons are beaten. */
  from: number;
  /** Where he may stand, px. */
  places: readonly number[];
}

const { gambler, gemKeeper, gravedigger } = STORY.people;
/** What the gambler calls the son whose shadow waits in a level, and the level itself. */
const sons: Partial<Record<LevelId, string>> = gambler.sons;
const stages: Partial<Record<LevelId, string>> = gambler.stages;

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
  guide: { ...teller('guide'), place: () => HUB.people.guide },
  storyteller: { ...teller('storyteller'), place: () => HUB.people.storyteller },
  fencer: { ...teller('fencer'), place: () => HUB.people.fencer },
  watcher: { ...teller('watcher'), place: (run) => HUB.people.watcher[stageAhead(run)] },
  gravedigger: {
    name: gravedigger.name,
    art: 'gravedigger',
    place: () => HUB.people.gravedigger,
    remark: ({ deaths }) => pickLine(gravedigger.says, deaths, deaths),
    talks: () => true,
    story: countDeaths,
  },
} satisfies Record<string, Villager>;

const { trees, speed, damage, health } = HUB.people.visitors;
const shops = [...speed, ...damage, ...health];
const anywhere = [...trees, ...shops];

/** Each of them knows another part of what happened to Haradhon's family. */
export const VISITORS = {
  elder: { ...teller('elder'), from: 0, places: anywhere },
  dancer: { ...teller('dancer'), from: 0, places: anywhere },
  woodcutter: { ...teller('woodcutter'), from: 1, places: damage },
  bookkeeper: { ...teller('bookkeeper'), from: 1, places: shops },
  stableboy: { ...teller('stableboy'), from: 2, places: speed },
  cook: { ...teller('cook'), from: 3, places: health },
  idler: { ...teller('idler'), from: 3, places: anywhere },
} satisfies Record<string, Visitor>;

/** Never more visitors at a time than this. */
const MOST_VISITORS = 3;

/** The two who open a window (scenes/TalkScene). */
export type DealerId = 'gambler' | 'gemKeeper';
export type VillagerId = keyof typeof VILLAGERS;
export type VisitorId = keyof typeof VISITORS;
export const PEOPLE: Record<VillagerId | VisitorId, Person> = { ...VILLAGERS, ...VISITORS };

/** Someone who is in the village now, and where, px. */
export interface Presence {
  id: VillagerId | VisitorId;
  x: number;
}

/** Who is there when the hero comes home. */
export function whoIsThere(run: RunState, random = Math.random): Presence[] {
  const residents = (Object.keys(VILLAGERS) as VillagerId[]).flatMap((id): Presence[] => {
    const x = VILLAGERS[id].place(run);
    return x === undefined ? [] : [{ id, x }];
  });
  return [...residents, ...drawVisitors(run, random)];
}

/**
 * The visitors change every time. One is there before the first son is beaten, and one more for each
 * son, up to three. Those whose story the hero has not heard to the end come first.
 */
export function drawVisitors(run: RunState, random = Math.random): Presence[] {
  // In judge mode every shop is open, so the people around them are there, too.
  const beaten = run.allOpen ? MOST_VISITORS : run.shadows.length;
  const drawn = (Object.keys(VISITORS) as VisitorId[])
    .filter((id) => VISITORS[id].from <= beaten)
    .map((id) => ({ id, order: random() + (run.heard.has(id) ? 1 : 0) }))
    .sort((a, b) => a.order - b.order)
    .slice(0, Math.min(MOST_VISITORS, 1 + beaten));
  // Who has only one place takes it before the others choose theirs.
  drawn.sort((a, b) => VISITORS[a.id].places.length - VISITORS[b.id].places.length);
  const taken = new Set<number>();
  return drawn.map(({ id }) => {
    const free = VISITORS[id].places.filter((place) => !taken.has(place));
    const x = free[Math.floor(random() * free.length)]!;
    taken.add(x);
    return { id, x };
  });
}

/** The stage the hero has to clear next. */
function stageAhead(run: RunState): LevelId {
  return LEVEL_ORDER.find((level) => !run.cleared.has(level)) ?? 'keep';
}

/** A text that never changes, or one for each stage that lies ahead. */
type ByStage<Text> = Text | Record<LevelId, Text>;

function atStage<Text>(text: ByStage<Text>, run: RunState): Text {
  return (text as Partial<Record<LevelId, Text>>)[stageAhead(run)] ?? (text as Text);
}

type TellerId = Exclude<keyof typeof STORY.people, DealerId | 'gravedigger'>;

/** Someone who only tells what stands under his name in the story. */
function teller(id: TellerId) {
  const { name, says, tells } = STORY.people[id];
  return {
    name,
    art: id,
    remark: (run: RunState) => atStage<string>(says, run),
    talks: () => true,
    story: (run: RunState) => atStage<readonly string[]>(tells, run),
  };
}

/** The deaths by who caused them, and what a death costs. */
function countDeaths({ deaths, deathsTo, cleared }: RunState): string[] {
  const { noDeaths, count, killers, tells, keeper } = gravedigger;
  const byBoss = Object.values(deathsTo).reduce((sum, kills) => sum + kills, 0);
  const tally = Object.entries({ ...deathsTo, others: deaths - byBoss })
    .filter(([, kills]) => kills > 0)
    .map(([who, kills]) => fillIn(`{times} to ${killers[who as keyof typeof killers]}`, kills));
  const first = deaths ? count.replace('{tally}', enumerate(tally)) : noDeaths;
  return [first, ...tells, ...(cleared.size > 0 ? [keeper] : [])];
}

function talkToGambler(run: RunState): Talk {
  const paid = run.collectBet();
  const { bet, coins, dare } = run;
  const stake = bet?.coins ?? coins;
  const forStage = (stage: LevelId) =>
    `${stake ? amount(stake, 'coin') : 'Your coins'} + 1 gem for ${stages[stage]}, on the first try`;
  if (bet?.stage) {
    const says = gambler.waitingForStage.replace('{stage}', stages[bet.stage]!);
    return { says, facts: [forStage(bet.stage)], answers: [] };
  }

  const facts = run.shadows.map((level) => {
    const times = WAGER[level]!;
    const sum = stake
      ? `${times} x ${stake} = ${amount(times * stake, 'coin')}`
      : `${times} x your coins`;
    return `${sum} for ${sons[level]}`;
  });
  if (bet) return { says: gambler.waiting, facts, answers: [] };

  if (dare) facts.push(forStage(dare));
  facts.push(gambler.rule);
  const gem = paid?.stage ? ' and a gem' : '';
  const deed = paid ? `He pays you ${amount(paid.coins * paid.times, 'coin')}${gem}.` : undefined;
  let says: string = fillIn(gambler.offer, WAGER.ghat!);
  if (paid?.stage) says = gambler.paidGem;
  else if (paid && run.betsWon === 1) says = fillIn(gambler.paid, paid.times);
  else if (run.bets) says = gambler.again.replace('{rates}', rates(run));
  if (dare) says += ` ${gambler.dare.replace('{stage}', stages[dare]!)}`;

  if (!coins) return { deed, says, facts, answers: [{ text: 'You have no coins to bet' }] };
  const all = `Bet all your ${amount(coins, 'coin')} on`;
  const answers = [{ text: `${all} a shadow`, act: () => run.placeBet() }];
  if (dare) answers.push({ text: `${all} ${stages[dare]}`, act: () => run.placeBet(dare) });
  return { deed, says, facts, answers };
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
  return enumerate(
    run.shadows.map((level) => fillIn(`{n} times for ${sons[level]}`, WAGER[level]!)),
  );
}

/** "one, two and three" */
function enumerate(items: string[]): string {
  const last = items.at(-1) ?? '';
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${last}` : last;
}

function amount(count: number, what: 'coin' | 'gem'): string {
  return `${count} ${what}${count === 1 ? '' : 's'}`;
}
