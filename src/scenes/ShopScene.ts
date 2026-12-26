import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { ABILITY_MAX, SHOP_PRICE, type AbilityId } from '@/config/run';
import { bus } from '@/core/EventBus';
import { STORY } from '@/content/story';
import { input } from '@/systems/InputManager';
import { run } from '@/systems/RunState';

const LABEL: Record<AbilityId, string> = { speed: 'Speed', damage: 'Damage', health: 'Max HP' };

/**
 * Shop overlay (opened with F at a trader in the Hub).
 * 1 = normal boost (+1 level) for coins. 2 = double boost (+2) for a gem.
 */
export class ShopScene extends Phaser.Scene {
  private shop: AbilityId = 'speed';
  private body!: Phaser.GameObjects.Text;
  private note!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.SHOP);
  }

  create(data: { shop: AbilityId }): void {
    this.shop = data.shop;
    const cx = GAME.WIDTH / 2;
    this.add.rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05070c, 0.75).setOrigin(0).setDepth(DEPTH.overlay);
    this.add.rectangle(cx, 270, 560, 300, 0x1a1420, 0.97).setStrokeStyle(3, 0xffb457).setDepth(DEPTH.overlay);

    this.add
      .text(cx, 145, STORY.shops[this.shop].title, {
        fontFamily: GAME.FONT,
        fontSize: '28px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.body = this.add
      .text(cx, 270, '', { fontFamily: GAME.MONO, fontSize: '16px', color: '#eaf3ff', align: 'center', lineSpacing: 8 })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.note = this.add
      .text(cx, 392, '', { fontFamily: GAME.FONT, fontSize: '14px', color: '#b7f0c8' })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.refresh();

    const kb = this.input.keyboard;
    kb?.on('keydown-ONE', () => this.buy(false));
    kb?.on('keydown-TWO', () => this.buy(true));
    for (const key of ['ESC', 'P']) kb?.on(`keydown-${key}`, () => this.close());
  }

  /** F comes from InputManager: it prevents the key's default, so Phaser never sees `keydown-F`. */
  override update(): void {
    if (input.consumeInteract()) this.close();
  }

  private refresh(): void {
    const level = run.abilities[this.shop];
    const maxed = level >= ABILITY_MAX;
    this.body.setText(
      [
        `${LABEL[this.shop]}  level ${level} / ${ABILITY_MAX}`,
        `Coins ${run.coins}    Gems ${run.gems}`,
        '',
        maxed ? 'Fully upgraded.' : `[1] Normal boost  +1   ${run.coinPrice(this.shop)} coins`,
        maxed ? '' : `[2] Double boost  +2   ${SHOP_PRICE.gems} gem`,
        '',
        '[ESC] / [F] leave',
      ].join('\n'),
    );
  }

  private buy(gem: boolean): void {
    const ok = gem ? run.buyWithGems(this.shop) : run.buyWithCoins(this.shop);
    this.note
      .setText(ok ? `${LABEL[this.shop]} boosted!` : gem ? 'You need a gem.' : 'Not enough coins.')
      .setColor(ok ? '#b7f0c8' : '#ffb4b4');
    bus.emit('run:changed', {});
    this.refresh();
  }

  private close(): void {
    input.clearTransient(); // keys pressed in the shop must not act now
    this.scene.stop();
    this.scene.resume(SCENES.GAME);
  }
}
