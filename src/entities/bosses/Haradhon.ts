import Phaser from 'phaser';
import type { ShadowId } from '@/content/bosses';
import { STORY } from '@/content/story';
import { playSfx } from '@/core/audio';
import { AURA, Boss } from '@/entities/bosses/Boss';
import { Bat } from '@/entities/enemies/Creatures';
import type { GameScene } from '@/scenes/GameScene';
import type { BossSense, BossStep } from '@/systems/BossBrain';
import { BossPhases } from '@/systems/BossPhases';
import { Darkness } from '@/systems/Darkness';

/**
 * While a shadow fights for him he hangs `up` px above the ground and `aside` px beside the
 * hero: on the screen, but out of reach. A jump and the highest blow reach 211 px.
 */
const ALOFT = { up: 250, aside: 200, alpha: 0.5 };
/** What he says up there stays below his waiting bar (HudScene), px from the top of the screen. */
const BELOW_BAR = 100;
/** The shadow he calls takes shape this far from the hero, px. */
const CALL_GAP = 240;
/** He comes down at least `gap` px from where the hero is when he starts, and stays on that line. */
const LANDING = { gap: 110, speed: 340 };
/**
 * In the dark the hero sees `sight` px, and every attack comes from `gap` px beside him: just
 * inside the reach of a slash, so a quick step away is enough.
 */
const DARK = { sight: 110, shade: 0.95, gap: 92, openMs: 300 };
/** After the light returns he waits this long, ms, before he may put it out again. */
const DARK_AGAIN = { min: 2000, max: 9000 };
/** He calls bats at most this often, and this high up. */
const BATS = { everyMs: 6000, height: 240 };

const IN_THE_AIR = new Set<BossStep['do']>(['rise', 'call', 'watch', 'land']);
/** In the dark he is only seen while the light goes out, when he strikes, and when he reels. */
const SEEN = new Set<BossStep['do']>(['dark', 'swing', 'strike', 'reel']);

/**
 * The last boss. His health has marks (`phases` in content/bosses.ts) that no blow carries
 * past until he has answered: he rises out of reach and calls the shadow of a son, who must
 * be beaten before he comes down, or he puts out the light and strikes from the dark.
 * Everything else he does like any other boss.
 */
export class Haradhon extends Boss {
  private readonly phases = new BossPhases(this.def.phases ?? [], this.maxHp);
  /** The shadow that fights for him. */
  private son?: Boss;
  /** The side of the hero he is on: 1 right, -1 left. */
  private side = 1;
  private aloft = false;
  /** Where he comes down, px. */
  private landing = 0;
  private bats: Bat[] = [];
  private batsIn = 0;
  private darkness?: Darkness;
  /** The light is out. */
  private dark = false;
  private darkIn = 0;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, 'haradhon');
  }

  protected override tick(time: number, delta: number): void {
    const ms = Math.min(delta, 50);
    this.batsIn -= ms;
    this.darkIn -= ms;
    if (this.game.player.dead) this.lightUp();
    super.tick(time, delta);
    this.darkness?.update();
    const { step } = this.brain;
    const seen = !this.dark || (step !== null && SEEN.has(step.do));
    this.setVisible(seen);
    this.aura.setVisible(!this.dark);
    // What the hero cannot see, he cannot hit, and he is not hurt by walking into it.
    if (!seen) this.untouchable = true;
  }

  protected override sense(): BossSense {
    this.bats = this.bats.filter((bat) => bat.alive);
    const { bats = 0, blind = [] } = this.phases.now ?? {};
    const seen = super.sense();
    return {
      ...seen,
      // In the air nothing stops him, so he is down when his feet are.
      grounded: this.aloft ? this.body.bottom >= this.arena.floor - 2 : seen.grounded,
      canSummon: this.batsIn <= 0 && this.bats.length < bats,
      guarded: this.son?.alive ?? false,
      blind: this.darkIn <= 0 ? blind : [],
    };
  }

  protected override begin(step: BossStep): void {
    if (this.dark && step.do === 'warn') this.stepOut();
    if (this.aloft && !IN_THE_AIR.has(step.do)) this.standAt(this.body.center.x);
    super.begin(step);
    this.aloft = IN_THE_AIR.has(step.do);
    this.body.checkCollision.none = this.aloft;
    this.body.setAllowGravity(!this.aloft);
    if (this.aloft) this.aura.setFillStyle(AURA.ghosts, 0.55);

    switch (step.do) {
      case 'rise':
        this.side = -Math.sign(this.heroDx) || 1;
        this.dismissBats();
        this.fade(ALOFT.alpha, step.ms);
        this.playRow('jump');
        this.showHp(true);
        playSfx(this.scene, 'sfx-teleport');
        break;
      case 'call':
        this.call(step.son);
        break;
      case 'watch':
        this.playRow('idle');
        break;
      case 'land':
        this.side = -Math.sign(this.heroDx) || 1;
        this.landing = this.beside(Math.max(LANDING.gap, Math.abs(this.heroDx)));
        this.fade(1, 500);
        this.playRow('fall');
        this.showHp();
        break;
      case 'rest':
        this.phases.end();
        break;
      case 'summon':
        this.summon();
        break;
      case 'dark':
        this.lightOut(step.ms);
        break;
      case 'light':
        this.lightUp();
        break;
    }
  }

  protected override act(step: BossStep, ms: number, time: number): void {
    switch (step.do) {
      case 'rise':
      case 'call':
      case 'watch':
        this.face(this.heroDx);
        this.flyTo(this.beside(ALOFT.aside), ALOFT.up + Math.sin(time / 400) * 8);
        break;
      case 'land': {
        this.face(this.heroDx);
        const { center, bottom } = this.body;
        const down = this.arena.floor - bottom;
        this.setVelocity((this.landing - center.x) * 5, Math.min(LANDING.speed, down * 20));
        break;
      }
      default:
        super.act(step, ms, time);
    }
  }

  /** In the dark only the mark gives him away. */
  protected override get zoneShown(): boolean {
    return !this.dark;
  }

  /** A spot `gap` px beside the hero: on the side he is on, or else on the side with room. */
  private beside(gap: number): number {
    const x = this.game.player.body.center.x;
    if (this.insideArena(x + this.side * gap) !== x + this.side * gap) this.side = -this.side;
    return this.insideArena(x + this.side * gap);
  }

  /* ---------------------------------------------------------- health */

  override hit(damage: number, fromX: number, combo = 0): boolean {
    const killed = super.hit(this.phases.limit(damage, this.hp), fromX, combo);
    const answer = killed ? null : this.phases.begin(this.hp);
    if (answer) this.brain.interrupt(answer);
    return killed;
  }

  override kill(): void {
    if (!this.alive) return;
    this.lightUp();
    this.dismissBats();
    super.kill();
    this.setVisible(true);
  }

  /* --------------------------------------------------------- helpers */

  private call(son: ShadowId): void {
    // Close over his head: up there he gives no warnings, and there is little room.
    this.say(STORY.bosses.haradhon.calls[son], { top: BELOW_BAR }, 12);
    this.play(this.anim('attack3', true));
    const x = this.beside(CALL_GAP);
    this.son = new Boss(this.game, x, this.arena.floor - 40, son, 'summoned');
    this.son.enter();
  }

  /** Refill his bats. They carry no coins, or the fight would be a coin farm. */
  private summon(): void {
    this.batsIn = BATS.everyMs;
    this.say(STORY.bosses.haradhon.bats);
    const { bats = 0 } = this.phases.now ?? {};
    for (const offset of [-140, 140].slice(this.bats.length, bats)) {
      const bat = new Bat(this.game, this.x + offset, this.arena.floor - BATS.height);
      bat.drop = 0;
      this.bats.push(bat);
    }
  }

  private dismissBats(): void {
    for (const bat of this.bats) bat.kill();
  }

  /* -------------------------------------------------------- the dark */

  private lightOut(ms: number): void {
    this.play(this.anim('attack3', true));
    this.fade(0, ms);
    if (this.dark) return; // a mark was reached in the dark
    this.dark = true;
    if (!this.darkness) {
      this.darkness = new Darkness(this.game, DARK.sight, DARK.shade);
      this.say(STORY.bosses.haradhon.dark);
    }
    this.darkness.close(ms);
    playSfx(this.scene, 'sfx-teleport');
  }

  private lightUp(): void {
    if (!this.dark) return;
    this.dark = false;
    this.darkIn = Phaser.Math.Between(DARK_AGAIN.min, DARK_AGAIN.max);
    this.fade(1, DARK.openMs);
    this.darkness?.open(DARK.openMs);
  }

  /** He comes out beside the hero, on either side, still unseen. */
  private stepOut(): void {
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.standAt(this.beside(DARK.gap));
    this.fade(1, 0);
  }
}
