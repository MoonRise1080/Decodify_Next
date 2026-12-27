import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { animKey, CREATURES, type CreatureId } from '@/core/creatures';
import { STORY } from '@/content/story';
import type { AbilityId } from '@/config/run';
import type { GameScene } from '@/scenes/GameScene';
import { SpeechBox } from '@/ui/SpeechBox';

const BY_SHOP: Record<AbilityId, { art: CreatureId; text: (typeof STORY.captives)[AbilityId] }> = {
  speed: { art: 'captive1', text: STORY.captives.speed },
  damage: { art: 'captive2', text: STORY.captives.damage },
  health: { art: 'captive3', text: STORY.captives.health },
};

/**
 * A villager held in a cage by the level's boss. The cage opens when the boss
 * falls; touching the freed villager rescues them and ends the level.
 */
export class Captive extends Phaser.GameObjects.Container {
  readonly shop: AbilityId;
  private readonly villagerName: string;
  freed = false;
  rescued = false;
  private sprite: Phaser.GameObjects.Sprite;
  private cage: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  private zone: Phaser.GameObjects.Zone;

  constructor(scene: GameScene, x: number, y: number, shop: AbilityId) {
    const floor = y + GAME.TILE_SIZE / 2;
    super(scene, x, floor);
    this.shop = shop;
    const info = BY_SHOP[shop];
    this.villagerName = info.text.name;

    const art = CREATURES[info.art];
    this.sprite = scene.add.sprite(0, 0, art.key, 0).setOrigin(0.5, 1);
    // Frame bottom has some padding; anchor the feet on the floor.
    this.sprite.y = art.frame - (art.body.y + art.body.h);
    this.sprite.setFlipX(true);
    if (scene.anims.exists(animKey(info.art))) this.sprite.play(animKey(info.art));
    this.sprite.setTint(0x9a9ab0);

    this.cage = scene.add.graphics();
    this.drawCage();

    this.label = scene.add
      .text(0, -98, `${this.villagerName}\n(caged)`, {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#ffd6d6',
        align: 'center',
        backgroundColor: '#0d1117aa',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5, 1);

    this.add([this.sprite, this.cage, this.label]);
    this.setDepth(DEPTH.npcs);
    scene.add.existing(this);

    this.zone = scene.add.zone(x, floor - 36, 56, 72);
    scene.physics.add.existing(this.zone, true);
    this.once('destroy', () => this.zone.destroy());
  }

  get trigger(): Phaser.GameObjects.Zone {
    return this.zone;
  }

  private drawCage(): void {
    const g = this.cage;
    g.clear();
    g.lineStyle(4, 0x3a3a44, 1);
    g.strokeRect(-34, -84, 68, 84);
    g.lineStyle(3, 0x6a6a7a, 1);
    for (let x = -24; x <= 24; x += 12) g.lineBetween(x, -84, x, 0);
    g.fillStyle(0x2a2a32, 1);
    g.fillRect(-38, -90, 76, 8);
    g.fillRect(-38, -4, 76, 6);
  }

  /** The boss is gone: the cage bars fall away. */
  free(): void {
    if (this.freed) return;
    this.freed = true;
    this.sprite.clearTint();
    this.scene.tweens.add({ targets: this.cage, alpha: 0, y: 30, duration: 500 });
    this.label.setText(`${this.villagerName}\nTouch to rescue`).setColor('#b7f0c8');
    this.scene.tweens.add({ targets: this.label, y: -104, duration: 500, yoyo: true, repeat: -1 });
  }

  /** The hero is here: thanks, over the name. */
  rescue(): void {
    this.rescued = true;
    this.scene.tweens.killTweensOf(this.label);
    this.label.setText(this.villagerName).setY(-98);
    const words = BY_SHOP[this.shop].text.lines.join(' ');
    new SpeechBox(this.scene, words, () => ({ x: this.x, y: this.y - 126 }));
  }
}
