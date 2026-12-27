import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { GameScene } from '@/scenes/GameScene';
import { CELL, paintMist, type Pattern } from '@/systems/mist';

/** The fog reaches this far over the edges of the screen, cells: the camera moves after it. */
const MARGIN = 6;
const COLUMNS = GAME.WIDTH / CELL + 2 * MARGIN;
const ROWS = GAME.HEIGHT / CELL + 2 * MARGIN;
/** How fast its two layers of banks drift, px/s, and how much faster the front one passes by. */
const DRIFT = [9, -14];
const NEARER = 0.25;
const TEXTURE = 'fog';
const BANKS = 'bg-thicket-fog';
/** The layer of the backdrop whose trunks show in the fog. They end above its floor, at this share. */
const WOOD = { key: 'bg-thicket-near', floor: 0.8 };

/**
 * Thick fog, thin only around the hero: the Thicket. It lies in the wood and does not move with him,
 * so he walks through its banks. How thick it is where: systems/mist.
 */
export class Fog {
  private readonly texture: Phaser.Textures.CanvasTexture;
  private readonly image: Phaser.GameObjects.Image;
  private readonly data: ImageData;
  private readonly pixels: Uint32Array;
  private readonly banks: Pattern;
  private readonly wood?: { pattern: Pattern; image: Phaser.GameObjects.Image };

  constructor(private scene: GameScene) {
    const { textures } = scene;
    this.texture = textures.exists(TEXTURE)
      ? (textures.get(TEXTURE) as Phaser.Textures.CanvasTexture)
      : textures.createCanvas(TEXTURE, COLUMNS, ROWS)!;
    this.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.data = this.texture.context.createImageData(COLUMNS, ROWS);
    this.pixels = new Uint32Array(this.data.data.buffer);
    // Without the file the fog is equally thick everywhere.
    this.banks = textures.exists(BANKS)
      ? readPattern(scene, BANKS, 1, (red) => red)
      : { width: 1, height: 1, values: new Uint8Array([128]) };
    const image = scene.children.list.find(
      (child) => child instanceof Phaser.GameObjects.Image && child.texture.key === WOOD.key,
    ) as Phaser.GameObjects.Image | undefined;
    if (image) {
      const pattern = readPattern(scene, WOOD.key, CELL, (red, green, blue, alpha, y) => {
        const dark = 255 - (red + green + blue) / 3;
        return (dark * alpha * Math.max(0, Math.min(1, (WOOD.floor - y) * 5))) / 255;
      });
      this.wood = { pattern, image };
    }
    this.image = scene.add
      .image(0, 0, TEXTURE)
      .setOrigin(0)
      .setScale(CELL)
      .setDepth(DEPTH.effects + 5);
    this.update();
  }

  update(): void {
    const { player, cameras, time } = this.scene;
    const { scrollX, scrollY } = cameras.main;
    const left = Math.floor(scrollX / CELL) - MARGIN;
    const top = Math.floor(scrollY / CELL) - MARGIN;
    const drifted = (speed: number) => (speed * time.now) / 1000 / CELL;
    paintMist(this.pixels, {
      columns: COLUMNS,
      rows: ROWS,
      hero: { x: player.x / CELL - left - 0.5, y: player.y / CELL - top - 0.5 },
      banks: [
        { pattern: this.banks, x: left + drifted(DRIFT[0]!), y: top },
        {
          pattern: this.banks,
          x: left + (scrollX * NEARER) / CELL + drifted(DRIFT[1]!) + 97,
          y: top + (scrollY * NEARER) / CELL + 61,
        },
      ],
      trunks: this.wood && {
        pattern: this.wood.pattern,
        x: left - (scrollX * (1 - this.wood.image.scrollFactorX)) / CELL,
        y: top - (this.wood.image.y + scrollY * (1 - this.wood.image.scrollFactorY)) / CELL,
      },
    });
    this.texture.context.putImageData(this.data, 0, 0);
    this.texture.refresh();
    this.image.setPosition(left * CELL, top * CELL);
  }
}

/** What `value` makes of each pixel of a texture, one for each cell of `size` px. */
function readPattern(
  scene: Phaser.Scene,
  key: string,
  size: number,
  value: (red: number, green: number, blue: number, alpha: number, y: number) => number,
): Pattern {
  const source = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const [width, height] = [source.width / size, source.height / size];
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  const context = canvas.getContext('2d')!;
  context.drawImage(source, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  const values = Uint8Array.from({ length: width * height }, (_, i) => {
    const [red, green, blue, alpha] = data.subarray(i * 4, i * 4 + 4);
    return value(red!, green!, blue!, alpha!, Math.floor(i / width) / height);
  });
  return { width, height, values };
}
