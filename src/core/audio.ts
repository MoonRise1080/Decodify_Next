import Phaser from 'phaser';

const MUTE_KEY = 'decodify.muted.v1';

let currentMusic: Phaser.Sound.BaseSound | null = null;
let currentMusicKey: string | null = null;
let fading: Phaser.Tweens.Tween | null = null;

export function playSfx(scene: Phaser.Scene, key: string, volume = 0.6): void {
  if (!scene.cache.audio.exists(key)) return;
  scene.sound.play(key, { volume });
}

export function playMusic(scene: Phaser.Scene, key: string, volume = 0.35): void {
  if (!scene.cache.audio.exists(key)) return;
  if (currentMusicKey === key && currentMusic?.isPlaying) return;

  stopMusic();
  const track = scene.sound.add(key, { loop: true, volume });
  currentMusic = track;
  currentMusicKey = key;

  if (scene.sound.locked) {
    scene.sound.once(Phaser.Sound.Events.UNLOCKED, () => {
      if (currentMusic === track && !track.isPlaying) {
        track.play();
      }
    });
  } else {
    track.play();
  }
}

/** The music fades out over `ms`, and it stays silent until something else is played. */
export function fadeMusic(scene: Phaser.Scene, ms: number): void {
  if (!currentMusic || fading) return;
  fading = scene.tweens.add({
    targets: currentMusic,
    volume: 0,
    duration: ms,
    onComplete: () => stopMusic(),
  });
}

export function stopMusic(): void {
  // A fade must not go on with a track that is gone.
  fading?.remove();
  fading = null;
  if (currentMusic) {
    currentMusic.stop();
    currentMusic.destroy();
    currentMusic = null;
    currentMusicKey = null;
  }
}

export function bindMuteToggle(scene: Phaser.Scene): void {
  scene.sound.mute = localStorage.getItem(MUTE_KEY) === '1';

  const onToggle = () => {
    const next = !scene.sound.mute;
    scene.sound.mute = next;
    localStorage.setItem(MUTE_KEY, next ? '1' : '0');
  };

  scene.input.keyboard?.on('keydown-M', onToggle);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.input.keyboard?.off('keydown-M', onToggle);
  });
}
