import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { WATER } from '@/core/animations';
import { paintsFloor } from '@/core/background';
import { createEntity } from '@/core/Registry';
import { TEX } from '@/core/textures';
import { levelHeight, levelWidth, kindForChar } from '@/data/legend';
import { Spring } from '@/entities/Spring';
import { Spikes } from '@/entities/Spikes';
import { groundFrame, platformFrame } from '@/systems/ground';
import { tileCenter } from '@/utils/math';
import type { GameScene } from '@/scenes/GameScene';
import type { Goal } from '@/entities/Goal';
import type { LevelDef, TileKind } from '@/types';

/**
 * Turns a level definition into a playable world.
 *
 * Responsibilities:
 *  - draw tiles
 *  - build *merged* static bodies for solid and one-way runs
 *  - place objects through the entity registry
 *  - answer `isSolidAt()` for enemies and other systems
 *
 * It knows nothing about the player, HUD, or scoring.
 */
export class LevelManager {
  readonly tileSize: number;
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly widthPx: number;
  readonly heightPx: number;

  readonly solids: Phaser.Physics.Arcade.StaticGroup;
  readonly oneways: Phaser.Physics.Arcade.StaticGroup;

  goal?: Goal;

  /** The ground tiles of this stage: its theme's own, or the usual ones. */
  private readonly ground: { tiles: string; platform: string };

  private solidGrid = new Set<string>();
  private spawned: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private scene: GameScene,
    private def: LevelDef,
  ) {
    this.tileSize = def.tileSize ?? GAME.TILE_SIZE;
    this.widthTiles = levelWidth(def);
    this.heightTiles = levelHeight(def);
    this.widthPx = this.widthTiles * this.tileSize;
    this.heightPx = this.heightTiles * this.tileSize;

    const own = resolveTheme(def.theme).ground;
    this.ground =
      own && scene.textures.exists(own)
        ? { tiles: own, platform: `${own}-platform` }
        : { tiles: TEX.ground, platform: TEX.groundPlatform };

    this.solids = scene.physics.add.staticGroup();
    this.oneways = scene.physics.add.staticGroup();
  }

  build(): void {
    this.buildTiles();
    this.buildBodies();
    this.spawnObjects();

    this.scene.physics.world.setBounds(0, 0, this.widthPx, this.heightPx);
  }

  /** Tile coordinates -> centre of that tile, in pixels. */
  tileToWorld(tx: number, ty: number): { x: number; y: number } {
    return { x: tileCenter(tx, this.tileSize), y: tileCenter(ty, this.tileSize) };
  }

  /** Is the tile under this world position solid? Used for ledge detection. */
  isSolidAt(px: number, py: number): boolean {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    return this.solidGrid.has(`${col},${row}`);
  }

  private kindAt(x: number, y: number): TileKind | null {
    const row = this.def.map[y];
    if (!row) return null;
    const char = row[x] ?? '.';
    return kindForChar(this.def, char);
  }

  private buildTiles(): void {
    // Level-sized background art (the Hub) already shows the floor: keep the
    // collision bodies but skip drawing solid / one-way tiles.
    const painted = paintsFloor(this.scene, resolveTheme(this.def.theme));

    for (let y = 0; y < this.heightTiles; y++) {
      for (let x = 0; x < this.widthTiles; x++) {
        const kind = this.kindAt(x, y);
        if (!kind) continue;

        const px = tileCenter(x, this.tileSize);
        const py = tileCenter(y, this.tileSize);

        switch (kind) {
          case 'solid': {
            this.solidGrid.add(`${x},${y}`);
            if (painted) break;
            this.drawGround(x, y, px, py);
            break;
          }
          case 'oneway':
            if (painted) break;
            this.drawPlatform(x, y, px, py);
            break;
          case 'spike':
            this.spawned.push(new Spikes(this.scene, px, py));
            break;
          case 'water':
          case 'thorns':
            this.spawned.push(new Spikes(this.scene, px, py, kind, this.kindAt(x, y - 1) === kind));
            break;
          case 'spring':
            this.spawned.push(new Spring(this.scene, px, py));
            break;
        }
      }
    }
  }

  private drawGround(x: number, y: number, px: number, py: number): void {
    if (!this.scene.textures.exists(this.ground.tiles)) {
      const exposedTop = this.kindAt(x, y - 1) !== 'solid';
      this.scene.add.image(px, py, exposedTop ? TEX.tileGrass : TEX.tileDirt).setDepth(DEPTH.tiles);
      return;
    }
    // Past the border of the map the ground goes on, so that no edge shows there.
    const frame = groundFrame((dx, dy) => {
      const [nx, ny] = [x + dx, y + dy];
      const outside = nx < 0 || ny < 0 || nx >= this.widthTiles || ny >= this.heightTiles;
      return outside || this.kindAt(nx, ny) === 'solid';
    });
    this.scene.add.image(px, py, this.ground.tiles, frame).setDepth(DEPTH.tiles);

    // The rough edge of the ground is a little see-through. Next to water, water shows there.
    const byWater = [x - 1, x + 1].some((nx) => this.kindAt(nx, y) === 'water');
    if (byWater && this.scene.anims.exists(WATER.anim)) {
      const surface = this.kindAt(x, y - 1) === 'solid' ? 0 : 8;
      this.scene.add
        .image(px, py, WATER.key, WATER.deepFrame)
        .setCrop(0, surface, this.tileSize, this.tileSize - surface)
        .setDepth(DEPTH.tiles - 1);
    }

    // The same next to a thin platform: without this there is a gap of a pixel or two.
    if (!this.scene.textures.exists(this.ground.platform)) return;
    const half = this.tileSize / 2;
    for (const [side, left] of [
      [-1, 0],
      [1, half],
    ]) {
      if (this.kindAt(x + side, y) !== 'oneway') continue;
      this.scene.add
        .image(px, py, this.ground.platform, platformFrame(true, true))
        .setCrop(left, 0, half, this.tileSize)
        .setDepth(DEPTH.tiles - 1);
    }
  }

  private drawPlatform(x: number, y: number, px: number, py: number): void {
    if (!this.scene.textures.exists(this.ground.platform)) {
      this.scene.add.image(px, py, TEX.tileOneway).setDepth(DEPTH.oneway);
      return;
    }
    const goesOn = (nx: number) => ['oneway', 'solid'].includes(this.kindAt(nx, y) ?? '');
    this.scene.add
      .image(px, py, this.ground.platform, platformFrame(goesOn(x - 1), goesOn(x + 1)))
      .setDepth(DEPTH.oneway);
  }

  /**
   * One body per contiguous run of tiles, not one per tile. Fewer bodies means
   * fewer collision checks and no "catching" on seams between tiles.
   */
  private buildBodies(): void {
    for (let y = 0; y < this.heightTiles; y++) {
      this.buildRunsInRow(y, 'solid', false);
      this.buildRunsInRow(y, 'oneway', true);
    }
  }

  private buildRunsInRow(y: number, kind: TileKind, oneWay: boolean): void {
    let runStart = -1;

    const close = (endExclusive: number) => {
      if (runStart < 0) return;
      const count = endExclusive - runStart;
      const width = count * this.tileSize;
      const cx = runStart * this.tileSize + width / 2;
      const cy = y * this.tileSize + this.tileSize / 2;

      const rect = this.scene.add.rectangle(cx, cy, width, this.tileSize, 0x000000, 0);
      this.scene.physics.add.existing(rect, true);
      const body = rect.body as Phaser.Physics.Arcade.StaticBody;
      if (oneWay) {
        // Only the top face collides: jump up through it, stand on top.
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
        this.oneways.add(rect);
      } else {
        this.solids.add(rect);
      }
      runStart = -1;
    };

    for (let x = 0; x <= this.widthTiles; x++) {
      const matches = x < this.widthTiles && this.kindAt(x, y) === kind;
      if (matches && runStart < 0) runStart = x;
      if (!matches) close(x);
    }
  }

  private spawnObjects(): void {
    for (const spec of this.def.objects ?? []) {
      const world = {
        ...spec,
        x: tileCenter(spec.x, this.tileSize),
        y: tileCenter(spec.y, this.tileSize),
      };

      const object = createEntity(this.scene, world);
      if (!object) continue;
      this.spawned.push(object);

      if (spec.type === 'goal') this.goal = object as Goal;
    }
  }
}
