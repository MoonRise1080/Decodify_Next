import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { HUB } from '@/config/hub';
import { animKey, CREATURES } from '@/core/creatures';
import type { GameScene } from '@/scenes/GameScene';
import { HubSpot } from '@/systems/HubSpot';
import { run } from '@/systems/RunState';
import { VILLAGERS, type VillagerId } from '@/systems/Villagers';

/** How close the hero comes before they turn to him, and before they speak to him, px. */
const NOTICE = 240;
const NEAR = 120;
/** Narrow enough to stay clear of the shop beside it, px. */
const TRIGGER = 60;
/** They are a little taller than the hero. */
const SCALE = 1.25;
/** How high over the ground the prompt is, and what they say: over their heads or over the prompt, px. */
const PROMPT_Y = 68;
const BUBBLE_Y = { alone: 66, overPrompt: 110 };

interface Person {
  id: VillagerId;
  sprite: Phaser.GameObjects.Sprite;
  spot?: HubSpot;
  near: boolean;
  bubble?: Phaser.GameObjects.Text;
}

/** The people in the village. Who is there, where, and what they say: systems/Villagers. */
export class HubPeople {
  private people: Person[] = [];

  constructor(private scene: GameScene) {
    for (const id of Object.keys(VILLAGERS) as VillagerId[]) {
      const { name, art, place, talks } = VILLAGERS[id];
      const x = place(run);
      if (x === undefined) continue;

      const sprite = scene.add
        .sprite(x, HUB.floorY, CREATURES[art].key, 0)
        .setOrigin(0.5, 1)
        .setScale(SCALE)
        .setDepth(DEPTH.npcs);
      if (scene.anims.exists(animKey(art))) sprite.play(animKey(art));

      const spot = talks(run)
        ? new HubSpot(scene, {
            x,
            width: TRIGGER,
            promptY: PROMPT_Y,
            prompt: `${name}\nPress F to talk`,
            scene: SCENES.TALK,
            data: { who: id },
          })
        : undefined;
      this.people.push({ id, sprite, spot, near: false });
    }
  }

  /** Returns true if it consumed the interact press. */
  update(): boolean {
    let used = false;
    for (const person of this.people) {
      const dx = this.scene.player.x - person.sprite.x;
      if (Math.abs(dx) < NOTICE) person.sprite.setFlipX(dx > 0); // the art looks left
      const near = Math.abs(dx) < NEAR;
      if (near && !person.near) this.speak(person);
      person.near = near;
      used = person.spot?.update() || used;
      const over = person.spot?.shown ? BUBBLE_Y.overPrompt : BUBBLE_Y.alone;
      person.bubble?.setY(HUB.floorY - over);
    }
    return used;
  }

  /** What he says by himself, if anything, in a bubble that stays long enough to be read. */
  private speak(person: Person): void {
    const line = VILLAGERS[person.id].remark(run);
    if (!line || person.bubble) return;
    const bubble = this.scene.add
      .text(person.sprite.x, 0, line, {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#0d1117',
        backgroundColor: '#f4f8ff',
        padding: { x: 10, y: 7 },
        align: 'center',
        wordWrap: { width: 230 },
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.effects)
      .setAlpha(0);
    person.bubble = bubble;
    this.scene.tweens.add({
      targets: bubble,
      alpha: 1,
      duration: 140,
      hold: 2000 + line.length * 40,
      yoyo: true,
      onComplete: () => {
        bubble.destroy();
        person.bubble = undefined;
      },
    });
  }
}
