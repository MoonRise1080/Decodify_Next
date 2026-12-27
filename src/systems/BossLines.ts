import type { BossId } from '@/content/bosses';
import { STORY } from '@/content/story';
import type { RunState } from '@/systems/RunState';

/** Whose kills a boss speaks of when his fight begins. The first one speaks of every death. */
const COUNTS: Record<BossId, readonly BossId[] | 'every death'> = {
  son1: 'every death',
  son2: ['son1'],
  son3: ['son1', 'son2'],
  haradhon: ['son1', 'son2', 'son3'],
};

/** What someone says once a number has reached `from` (see `opens` in content/story.ts). */
export interface LineGroup {
  from: number;
  lines: readonly string[];
}

type Deaths = Pick<RunState, 'deaths' | 'deathsTo'>;

/** The number a boss speaks of. */
export function deathsCounted(id: BossId, { deaths, deathsTo }: Deaths): number {
  const kills = COUNTS[id];
  if (kills === 'every death') return deaths;
  return kills.reduce((sum, boss) => sum + deathsTo[boss], 0);
}

/** What a boss says when his fight begins, by how often the hero has died so far. Phaser-free. */
export function bossLine(id: BossId, run: Deaths): string {
  return pickLine(STORY.bosses[id].opens, deathsCounted(id, run), run.deathsTo[id]);
}

/** The line for this number. `visit` picks another one each time the hero comes back. */
export function pickLine(groups: readonly LineGroup[], count: number, visit: number): string {
  const { lines } = groups.filter(({ from }) => from <= count).at(-1)!;
  return fillIn(lines[visit % lines.length]!, count);
}

const NUMBERS = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');

/** Puts the number into a line: {n} and {times}, or {N} and {Times} with a capital letter. */
export function fillIn(line: string, count: number): string {
  const n = NUMBERS[count] ?? String(count);
  const times = ['never', 'once', 'twice'][count] ?? `${n} times`;
  const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
  return line
    .replaceAll('{n}', n)
    .replaceAll('{N}', capital(n))
    .replaceAll('{times}', times)
    .replaceAll('{Times}', capital(times));
}
