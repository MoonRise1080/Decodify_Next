import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { clamp } from '@/utils/math';

/** Room to the edges of the screen, px. At the top it is the strip of the HUD. */
const EDGE = { side: 8, top: 58, bottom: 8 };
/** The longest row, px. */
const WRAP = 240;
/**
 * Pushed down by the top of the screen it would hide his head, so it gives way to the side: it starts
 * `from` px below its place, and `to` px below it stands `gap` px beside him.
 */
const BESIDE = { from: 24, to: 40, gap: 22 };
const FADE_MS = 140;

/** Where the middle of its lower edge belongs, px, or undefined once the speaker is out of sight. */
export type SpeechSpot = () => { x: number; y: number } | undefined;

export interface SpeechOptions {
  /** How long it stays, ms. Infinity: until `close`. */
  holdMs?: number;
  /** How far it stays from the top of the screen, px. */
  top?: number;
}

/** How long a line stays, ms: long enough to be read. */
function readingMs(line: string): number {
  return 2000 + line.length * 40;
}

/**
 * What someone says, in a see-through black box over his head, or beside it if he is too high up. It
 * goes where he goes, but not off the screen. Once he is out of sight it stays where he was last seen, so that it never gives away
 * where he hides (Haradhon in the dark).
 */
export class SpeechBox extends Phaser.GameObjects.Text {
  private closing = false;
  private readonly top: number;
  /** The side with more room when he began: 1 right, -1 left. */
  private side = 0;

  constructor(
    scene: Phaser.Scene,
    line: string,
    private spot: SpeechSpot | undefined,
    { holdMs = readingMs(line), top = EDGE.top }: SpeechOptions = {},
  ) {
    super(scene, 0, 0, line, {
      fontFamily: GAME.FONT,
      fontSize: '14px',
      color: '#ffffff',
      backgroundColor: '#000000b3',
      padding: { x: 10, y: 7 },
      align: 'center',
      wordWrap: { width: WRAP },
    });
    scene.add.existing(this);
    this.top = top;
    this.setWordWrapWidth(this.evenWidth());
    // Over the fog and the dark, or nobody could read it there, but under a boss's warnings.
    this.setOrigin(0.5, 1)
      .setDepth(DEPTH.effects + 5.5)
      .setAlpha(0);

    // The camera moves right before it draws. Any earlier, and the box would lag behind it.
    const camera = scene.cameras.main;
    const { FOLLOW_UPDATE } = Phaser.Cameras.Scene2D.Events;
    camera.on(FOLLOW_UPDATE, this.follow, this);
    this.once('destroy', () => camera.off(FOLLOW_UPDATE, this.follow, this));
    this.follow();

    scene.tweens.add({ targets: this, alpha: 1, duration: FADE_MS });
    if (Number.isFinite(holdMs)) scene.time.delayedCall(holdMs, () => this.close());
  }

  /** He is done, or interrupted. */
  close(): void {
    if (this.closing || !this.active) return;
    this.closing = true;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      duration: FADE_MS,
      onComplete: () => this.destroy(),
    });
  }

  /** As narrow as it goes without another row, or the last one may be a single word. */
  private evenWidth(): number {
    const rows = (width: number) => {
      this.style.wordWrapWidth = width;
      return this.getWrappedText().length;
    };
    const fewest = rows(WRAP);
    let width = WRAP;
    while (width > 60 && rows(width - 8) === fewest) width -= 8;
    return width;
  }

  private follow(): void {
    const spot = this.spot?.();
    if (!spot) {
      this.spot = undefined;
      return;
    }
    const view = this.scene.cameras.main.worldView;
    this.side ||= spot.x > view.centerX ? -1 : 1;
    const highest = view.top + this.top + this.height;
    const aside = clamp((highest - spot.y - BESIDE.from) / (BESIDE.to - BESIDE.from), 0, 1);
    const x = spot.x + this.side * aside * (this.width / 2 + BESIDE.gap);
    const half = this.width / 2 + EDGE.side;
    this.setPosition(
      Math.round(clamp(x, view.left + half, view.right - half)),
      Math.round(clamp(spot.y, highest, view.bottom - EDGE.bottom)),
    );
  }
}
