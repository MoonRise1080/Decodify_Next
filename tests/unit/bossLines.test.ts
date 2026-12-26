import { describe, expect, it } from 'vitest';
import type { BossId } from '@/content/bosses';
import { STORY } from '@/content/story';
import { bossLine, deathsCounted, fillIn } from '@/systems/BossLines';
import { RunState } from '@/systems/RunState';

const IDS: BossId[] = ['son1', 'son2', 'son3', 'haradhon'];

/** The groups of lines he opens his fight with. */
const groupsOf = (id: BossId): readonly { from: number; lines: readonly string[] }[] =>
  STORY.bosses[id].opens;

/** A run in which the hero died in these fights, and `elsewhere` times outside of any. */
function runWith(fights: BossId[], elsewhere = 0): RunState {
  const run = new RunState();
  for (const foe of [...fights, ...Array<null>(elsewhere).fill(null)]) {
    run.foe = foe;
    run.die();
  }
  return run;
}

describe('the number a boss speaks of', () => {
  const run = runWith(['son1', 'son1', 'son2', 'son3', 'son3', 'son3', 'haradhon'], 4);

  it('is every death for the Youngest', () => {
    expect(deathsCounted('son1', run)).toBe(11);
  });

  it('is the deaths to the younger brothers for the Middle and the Eldest', () => {
    expect(deathsCounted('son2', run)).toBe(2);
    expect(deathsCounted('son3', run)).toBe(3);
  });

  it('is the deaths to all his sons for Haradhon', () => {
    expect(deathsCounted('haradhon', run)).toBe(6);
  });
});

describe.each(IDS)('the opening lines of %s', (id) => {
  const groups = groupsOf(id);
  /** A run in which he speaks of `count`, and has not killed the hero himself. */
  const counting = (count: number) =>
    id === 'son1' ? runWith([], count) : runWith(Array<BossId>(count).fill('son1'));

  it('start with a hero who never died, and rise from there', () => {
    expect(bossLine(id, new RunState())).toBe(groups[0]!.lines[0]);
    const from = groups.map((group) => group.from);
    expect(from[0]).toBe(0);
    expect(from).toEqual([...new Set(from)].sort((a, b) => a - b));
  });

  it('change exactly when his number reaches the next group', () => {
    groups.forEach(({ from, lines }, i) => {
      expect(bossLine(id, counting(from))).toBe(fillIn(lines[0]!, from));
      const next = groups[i + 1]?.from ?? from + 20;
      expect(bossLine(id, counting(next - 1))).toBe(fillIn(lines[0]!, next - 1));
    });
  });

  it('take turns each time the hero comes back to him', () => {
    for (let own = 0; own < 5; own++) {
      const run = counting(id === 'son1' ? 0 : 3);
      for (let i = 0; i < own; i++) {
        run.foe = id;
        run.die();
      }
      const count = deathsCounted(id, run);
      const { lines } = groups.filter(({ from }) => from <= count).at(-1)!;
      expect(bossLine(id, run)).toBe(fillIn(lines[own % lines.length]!, count));
    }
  });

  it('are short enough to read in a fight, and leave no gap for a number', () => {
    for (const { from, lines } of groups) {
      for (const line of lines) {
        const said = fillIn(line, Math.max(from, 11));
        expect(said, said).not.toMatch(/[{}]/);
        expect(said.length, said).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe('fillIn', () => {
  it('writes the number as people say it', () => {
    const said = (count: number) => fillIn('{n}, {times}', count);
    expect([1, 2, 3, 12, 13].map(said)).toEqual([
      'one, once',
      'two, twice',
      'three, three times',
      'twelve, twelve times',
      '13, 13 times',
    ]);
  });

  it('starts with a capital where the line asks for it', () => {
    expect(fillIn('{Times} you fell. {N}!', 2)).toBe('Twice you fell. Two!');
  });
});
