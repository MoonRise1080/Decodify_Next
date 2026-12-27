import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { playSfx } from '@/core/audio';
import { bus } from '@/core/EventBus';
import { PanelScene } from '@/scenes/PanelScene';
import { run } from '@/systems/RunState';
import { VILLAGERS, type DealerId, type Talk } from '@/systems/Villagers';

const WIDTH = 660;
const MARGIN = 32;
const GAP = 16;
/** Room for the name at the top. */
const HEADING = 50;

/** A talk with the gambler or the gem keeper (opened with F). What is said: systems/Villagers. */
export class TalkScene extends PanelScene {
  private who: DealerId = 'gambler';
  private talk!: Talk;
  private deed!: Phaser.GameObjects.Text;
  private says!: Phaser.GameObjects.Text;
  private terms!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.TALK);
  }

  create(data: { who: DealerId }): void {
    this.who = data.who;
    this.openPanel(VILLAGERS[this.who].name, WIDTH, 300);
    const text = (style: Phaser.Types.GameObjects.Text.TextStyle) =>
      this.add
        .text((GAME.WIDTH - WIDTH) / 2 + MARGIN, 0, '', {
          color: '#eaf3ff',
          lineSpacing: 6,
          ...style,
        })
        .setDepth(DEPTH.overlay);
    const terms = { fontFamily: GAME.MONO, fontSize: '15px', color: '#ffe9a8' };
    this.deed = text(terms);
    this.says = text({
      fontFamily: GAME.FONT,
      fontSize: '17px',
      wordWrap: { width: WIDTH - 2 * MARGIN },
    });
    this.terms = text(terms);
    this.refresh();
  }

  /** He speaks, and the window grows with what he has to say. */
  private refresh(): void {
    const { coins } = run;
    this.talk = VILLAGERS[this.who].talk(run);
    if (run.coins > coins) playSfx(this, 'sfx-coin'); // he paid
    bus.emit('run:changed', {});

    const answers = this.talk.answers.map(({ text, act }, i) =>
      act ? `[${i + 1}] ${text}` : `    ${text}`,
    );
    this.deed.setText(this.talk.deed ?? '');
    this.says.setText(`“${this.talk.says}”`);
    this.terms.setText([...this.talk.facts, '', ...answers, '[ESC] / [F] leave'].join('\n'));

    const texts = [this.deed, this.says, this.terms].filter(({ text }) => text);
    const height = HEADING + texts.reduce((sum, text) => sum + GAP + text.height, 0) + MARGIN;
    let y = (GAME.HEIGHT - height) / 2;
    this.panel.setSize(WIDTH, height);
    this.heading.setY(y + 34);
    y += HEADING;
    for (const text of texts) {
      text.setY(y + GAP);
      y += GAP + text.height;
    }
  }

  protected override choose(key: 1 | 2): void {
    const act = this.talk.answers[key - 1]?.act;
    if (!act) return;
    playSfx(this, 'sfx-click');
    act();
    this.refresh();
  }
}
