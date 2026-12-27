import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { registerAnimations } from '@/core/animations';
import { bindMuteToggle, playSfx } from '@/core/audio';
import { createBackground } from '@/core/background';
import { createGameTextures } from '@/core/textures';
import { PLAYER_SPEC } from '@/content/player';
import { STORY } from '@/content/story';
import { ASSET_MANIFEST, assetUrl } from '@/config/assets';
import { CREATURES, createCreaturePlaceholders, registerCreatureAnims } from '@/core/creatures';
import { input } from '@/systems/InputManager';
import { run } from '@/systems/RunState';
import { save } from '@/systems/SaveManager';

/**
 * Boot: build the generated art and restore tuning, then move on.
 * Nothing is drawn here — this scene exists so the rest of the game can assume
 * textures already exist. Animations are registered at the end of preload, so
 * custom spritesheets have loaded by then.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    loadTuningOverrides();
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

/**
 * Preload: the place to load external files.
 *
 * Loads any custom art discovered by src/config/assets.ts plus optional audio
 * from public/audio/. Missing audio files are ignored at playback time so the
 * game still boots and finishes silently.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    // Replace generated placeholders with real art when the file exists.
    // See src/config/assets.ts; missing files are skipped (no 404s).
    for (const entry of ASSET_MANIFEST) {
      const url = assetUrl(entry.file);
      if (!url) continue;
      if (this.textures.exists(entry.key)) this.textures.remove(entry.key);
      if (entry.frame) {
        this.load.spritesheet(entry.key, url, {
          frameWidth: entry.frame.width,
          frameHeight: entry.frame.height,
        });
      } else {
        this.load.image(entry.key, url);
      }
    }
    // Creature strips (enemies, bosses, captives, shopkeepers).
    for (const art of Object.values(CREATURES)) {
      const url = assetUrl(art.file);
      if (url) this.load.spritesheet(art.key, url, { frameWidth: art.frame, frameHeight: art.frame });
    }

    // Optional audio tracks (place files in public/audio/ and match extensions)
    this.load.audio('bgm-hub', 'audio/bgm-hub.mp3');
    this.load.audio('bgm-boss', 'audio/bgm-boss.mp3');
    this.load.audio('bgm-final-boss', 'audio/bgm-final-boss.mp3');

    this.load.audio('sfx-jump', 'audio/sfx-jump.ogg');
    this.load.audio('sfx-attack', 'audio/sfx-attack.ogg');
    this.load.audio('sfx-coin', 'audio/sfx-coin.ogg');
    this.load.audio('sfx-teleport', 'audio/sfx-teleport.ogg');
    this.load.audio('sfx-click', 'audio/sfx-click.ogg');
  }

  create(): void {
    // Animations are registered *after* preload, so a custom hero sheet is
    // guaranteed to exist when the animation frames are resolved.
    registerAnimations(this, PLAYER_SPEC);
    createCreaturePlaceholders(this);
    registerCreatureAnims(this);
    this.scene.start(SCENES.TITLE);
  }
}

/** The snow behind the small texts is as light as they are. */
const OUTLINE = { stroke: '#2a1018', strokeThickness: 4 };

const FOOTER = 'Prototype build   ·   R twice resets saved progress';

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private footer!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    bindMuteToggle(this);

    const theme = resolveTheme('castle');
    createBackground(this, theme, GAME.WIDTH);

    const centerX = GAME.WIDTH / 2;

    this.add
      .text(centerX, 150, 'DECODIFY', {
        fontFamily: GAME.FONT,
        fontSize: '72px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1b2430',
        strokeThickness: 10,
      })
      .setOrigin(0.5)
      .setShadow(0, 6, '#00000055', 12);

    this.add
      .text(centerX, 214, STORY.subtitle, {
        fontFamily: GAME.FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ff9a8a',
        stroke: '#1b0f14',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    this.add
      .text(centerX, 244, STORY.tagline, {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#eaf3ff',
        ...OUTLINE,
        align: 'center',
        wordWrap: { width: 720 },
      })
      .setOrigin(0.5);

    const hero = this.add.sprite(centerX, 316, PLAYER_SPEC.texture, 0).setScale(2);
    hero.play('player-run');
    this.tweens.add({
      targets: hero,
      y: 300,
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.add
      .text(centerX, 392, 'Press ENTER to begin   ·   L for Level Select', {
        fontFamily: GAME.FONT,
        fontSize: '24px',
        color: '#ffd166',
        ...OUTLINE,
      })
      .setOrigin(0.5)
      .setShadow(0, 3, '#00000066', 6);

    this.add
      .text(
        centerX,
        444,
        '← → move   W/↑ jump   SPACE attack, A·S·D combo   ↓ dash, once learned   F enter   M mute',
        {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: '#dbe7ff',
          ...OUTLINE,
        },
      )
      .setOrigin(0.5);

    this.footer = this.add
      .text(centerX, GAME.HEIGHT - 28, FOOTER, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#c9d6e8',
        ...OUTLINE,
      })
      .setOrigin(0.5);

    this.input.keyboard?.on('keydown-ENTER', () => this.play());
    input.clearTransient();
    this.input.once('pointerdown', () => this.play());
    this.input.keyboard?.on('keydown-R', () => this.resetProgress());
    this.input.keyboard?.on('keydown-L', () => this.scene.start(SCENES.LEVEL_SELECT));
  }

  /** Space comes from InputManager: it prevents the key's default, so Phaser never sees it. */
  override update(): void {
    if (input.consumeCombo().includes('space')) this.play();
  }

  /** ENTER or Space: a fresh run in the Hub. L: Level Select (judges, U unlocks all). */
  private play(): void {
    playSfx(this, 'sfx-click');
    run.reset();
    this.scene.start(SCENES.GAME, { levelId: 'hub' });
  }

  private resetProgress(): void {
    playSfx(this, 'sfx-click');

    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor('#ffb4b4');
      this.time.delayedCall(2500, () => {
        this.resetArmed = false;
        this.footer.setText(FOOTER).setColor('#c9d6e8');
      });
      return;
    }

    save.reset();
    this.resetArmed = false;
    this.footer.setText('Progress erased.').setColor('#b7f0c8');
  }
}