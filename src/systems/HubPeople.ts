import Phaser from 'phaser';
import { DEPTH, SCENES } from '@/config/game';
import { HUB } from '@/config/hub';
import { playSfx } from '@/core/audio';
import { animKey, CREATURES } from '@/core/creatures';
import type { GameScene } from '@/scenes/GameScene';
import { HubSpot, openWindow } from '@/systems/HubSpot';
import { run } from '@/systems/RunState';
import { PEOPLE, whoIsThere, type Presence } from '@/systems/Villagers';
import { SpeechBox, type SpeechOptions } from '@/ui/SpeechBox';

/** How close the hero comes before they turn to him, and before they speak to him, px. */
const NOTICE = 240;
const NEAR = 120;
/** Narrow enough to stay clear of the shop beside it, px. */
const TRIGGER = 60;
/** They are a little taller than the hero. */
const SCALE = 1.25;
/** How high over the ground the prompt is, and what they say: over their heads or over the prompt, px. */
const PROMPT_Y = 68;
const WORDS_Y = { alone: 66, overPrompt: 114 };

interface Neighbour {
  id: Presence['id'];
  sprite: Phaser.GameObjects.Sprite;
  spot?: HubSpot;
  /** He has said what he says by himself. Once is enough until the hero comes home again. */
  greeted: boolean;
}

/** The people in the village. Who is there, where, and what they say: systems/Villagers. */
export class HubPeople {
  private people: Neighbour[] = [];
  /** Whoever speaks. One at a time, or the boxes would cover each other. */
  private speaker?: Neighbour;
  private words?: SpeechBox;
  /** What he tells, and the page he is at. Without it, he only said something by himself. */
  private story?: { pages: readonly string[]; at: number };

  constructor(private scene: GameScene) {
    for (const { id, x } of whoIsThere(run)) {
      const { art, talks } = PEOPLE[id];
      const sprite = scene.add
        .sprite(x, HUB.floorY, CREATURES[art].key, 0)
        .setOrigin(0.5, 1)
        .setScale(SCALE)
        .setDepth(DEPTH.npcs);
      if (scene.anims.exists(animKey(art))) {
        // Not all in step.
        sprite.play({ key: animKey(art), startFrame: Phaser.Math.Between(0, 4) });
      }

      const person: Neighbour = { id, sprite, greeted: false };
      if (talks(run)) {
        person.spot = new HubSpot(scene, {
          x,
          width: TRIGGER,
          promptY: PROMPT_Y,
          prompt: this.prompt(person),
          use: () => this.answer(person),
        });
      }
      this.people.push(person);
    }
  }

  /** Returns true if it consumed the interact press. */
  update(): boolean {
    const { x } = this.scene.player;
    const gap = ({ sprite }: Neighbour) => Math.abs(x - sprite.x);
    for (const person of this.people) {
      if (gap(person) < NOTICE) person.sprite.setFlipX(x > person.sprite.x); // the art looks left
    }

    if (this.speaker && (!this.words?.active || gap(this.speaker) > NEAR)) this.hush();
    const near = this.people.filter((person) => gap(person) < NEAR);
    near.sort((a, b) => gap(a) - gap(b));
    const next = near.find(({ greeted }) => !greeted);
    // Whoever is nearest may interrupt, but not a story.
    if (next && (!this.speaker || (next === near[0] && !this.story))) this.greet(next);

    let used = false;
    for (const person of this.people) used = person.spot?.update(person === near[0]) || used;
    return used;
  }

  /** What he says by himself, if anything. */
  private greet(person: Neighbour): void {
    person.greeted = true;
    const line = PEOPLE[person.id].remark(run);
    if (line) this.say(person, line);
  }

  /** F: a window opens, or he tells the next page. After the last one he is done. */
  private answer(person: Neighbour): void {
    const { story, talk } = PEOPLE[person.id];
    if (talk) {
      openWindow(this.scene, SCENES.TALK, { who: person.id });
      return;
    }
    const told = this.speaker === person ? this.story : undefined;
    const { pages, at } = told ? { ...told, at: told.at + 1 } : { pages: story!(run), at: 0 };
    playSfx(this.scene, 'sfx-click');
    if (at === pages.length) {
      this.hush();
      return;
    }
    if (at === pages.length - 1) run.heard.add(person.id);
    this.say(person, pages[at]!, { holdMs: Infinity });
    this.story = { pages, at };
    person.greeted = true;
    person.spot?.relabel(this.prompt(person));
  }

  private prompt(person: Neighbour): string {
    const { name } = PEOPLE[person.id];
    if (this.speaker !== person || !this.story) return `${name}\nPress F to talk`;
    const { pages, at } = this.story;
    const last = at === pages.length - 1;
    return `${name}\nPress F ${last ? 'to leave' : 'for more'} (${at + 1}/${pages.length})`;
  }

  private say(person: Neighbour, line: string, options?: SpeechOptions): void {
    this.hush();
    this.speaker = person;
    this.words = new SpeechBox(
      this.scene,
      line,
      () => {
        const up = person.spot?.shown ? WORDS_Y.overPrompt : WORDS_Y.alone;
        return { x: person.sprite.x, y: HUB.floorY - up };
      },
      options,
    );
  }

  private hush(): void {
    const { speaker } = this;
    this.words?.close();
    this.speaker = this.words = this.story = undefined;
    speaker?.spot?.relabel(this.prompt(speaker));
  }
}
