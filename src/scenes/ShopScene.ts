import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { ABILITY_MAX, SHOP_SKILL, SKILLS, type AbilityId, type SkillId } from '@/config/run';
import { bus } from '@/core/EventBus';
import { STORY } from '@/content/story';
import { PanelScene } from '@/scenes/PanelScene';
import { run } from '@/systems/RunState';

const LABEL: Record<AbilityId, string> = { speed: 'Speed', damage: 'Damage', health: 'Max HP' };

/** What a skill does, in words, for one of its `levels` in SKILLS. */
const EFFECT: Record<SkillId, (value: number) => string> = {
  dash: (ms) => `every ${ms / 1000} s`,
  attackSpeed: (rate) => `+${Math.round((rate - 1) * 100)}%`,
  invulnerability: (ms) => `${ms / 1000} s after a hit`,
};

/**
 * Shop overlay (opened with F at a trader in the Hub).
 * 1 = +1 level of the shop's ability for coins. 2 = +1 level of its skill for gems.
 */
export class ShopScene extends PanelScene {
  private shop: AbilityId = 'speed';
  private body!: Phaser.GameObjects.Text;
  private note!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.SHOP);
  }

  create(data: { shop: AbilityId }): void {
    this.shop = data.shop;
    const cx = GAME.WIDTH / 2;
    this.openPanel(STORY.shops[this.shop].title, 560, 340);

    this.body = this.add
      .text(cx, 270, '', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#eaf3ff',
        align: 'center',
        lineSpacing: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.note = this.add
      .text(cx, 414, '', { fontFamily: GAME.FONT, fontSize: '14px', color: '#b7f0c8' })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.refresh();
  }

  protected override choose(key: 1 | 2): void {
    this.buy(key === 2);
  }

  private refresh(): void {
    const { shop } = this;
    const skill = SHOP_SKILL[shop];
    const { levels } = SKILLS[skill];
    const level = run.skills[skill];
    const effect = EFFECT[skill];
    const price = run.gemPrice(skill);
    this.body.setText(
      [
        `Coins ${run.coins}    Gems ${run.gems}`,
        '',
        `${LABEL[shop]}  level ${run.abilities[shop]} / ${ABILITY_MAX}`,
        run.canUpgrade(shop) ? `[1] +1 level   ${run.coinPrice(shop)} coins` : 'Fully upgraded.',
        '',
        `${STORY.skills[skill].name}  level ${level} / ${levels.length}   ${effect(levels[level - 1])}`,
        price
          ? `[2] ${effect(levels[level])}   ${price} gem${price > 1 ? 's' : ''}`
          : 'Fully upgraded.',
        '',
        '[ESC] / [F] leave',
      ].join('\n'),
    );
  }

  private buy(gem: boolean): void {
    const skill = SHOP_SKILL[this.shop];
    const ok = gem ? run.buyWithGems(skill) : run.buyWithCoins(this.shop);
    const what = gem ? STORY.skills[skill].name : LABEL[this.shop];
    this.note
      .setText(ok ? `${what} improved!` : gem ? 'Not enough gems.' : 'Not enough coins.')
      .setColor(ok ? '#b7f0c8' : '#ffb4b4');
    bus.emit('run:changed', {});
    this.refresh();
  }
}
