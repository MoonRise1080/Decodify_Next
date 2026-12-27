/**
 * Shared, framework-free types.
 *
 * Everything here is data only. Nothing in this file imports Phaser, which is
 * why the level validator and the unit tests can use it in plain Node.
 */

/** The kinds of tile the level loader understands. */
export type TileKind = 'solid' | 'oneway' | 'spike' | 'spring' | 'water' | 'thorns';

/** A point in **tile** units (fractional values are allowed). */
export interface TilePoint {
  x: number;
  y: number;
}

/**
 * One thing to place in a level. `type` is looked up in the entity registry,
 * so participants add new object types without touching the loader.
 */
export interface SpawnSpec {
  type: string;
  x: number;
  y: number;
  [key: string]: unknown;
}

/**
 * A level is plain JSON: a rectangular ASCII map plus a list of objects.
 * See docs/LEVEL_FORMAT.md for a guided tour.
 */
export interface LevelDef {
  id: string;
  world: number;
  name: string;
  /** Visual theme. Defaults to `meadow`. */
  theme?: ThemeName;
  /** Optional override; defaults to GAME.TILE_SIZE (32). */
  tileSize?: number;
  /** Where the player appears, in tile units. */
  playerStart: TilePoint;
  /** Maps single characters in `map` to a tile kind. Unlisted chars are empty. */
  legend: Record<string, TileKind>;
  /** Equal-length rows of characters. */
  map: string[];
  /** Enemies, coins, NPCs, the goal, platforms… */
  objects?: SpawnSpec[];
  /**
   * The last tile before a long drop to the boss, in tile units: the tile the hero stands in. The
   * camera shows him the ground there, and below it the music is silent until the boss wakes.
   */
  lastDrop?: TilePoint;
  /** Short line shown when the level starts. */
  hint?: string;
}

export type ThemeName =
  'meadow' | 'cave' | 'dusk' | 'hub' | 'water' | 'grove' | 'thicket' | 'castle';

/** A picture that repeats sideways, cut to the rows it paints: empty ones cost as much to draw. */
export interface BackgroundLayer {
  key: string;
  /** Top of the picture on the screen, px. */
  y: number;
  /** Share of the camera's movement: 0 stands still, 1 moves with the ground. */
  scroll: number;
}

/** Theme colours + which tile textures to draw. */
export interface Theme {
  sky: number;
  hillFar: number;
  hillNear: number;
  cloud: number;
  accent: number;
  /** Optional full-screen background texture key (falls back to shapes). */
  bg?: string;
  /** Painted strips, far to near. Used instead of `bg` when all their files exist. */
  layers?: readonly BackgroundLayer[];
  /**
   * The `bg` image is level-sized art placed in world space (it scrolls with
   * the level at its native size) and already paints the floor, so solid and
   * one-way tiles are not drawn. Only applies when the image file exists.
   */
  bgWorld?: boolean;
  /** Draw stars / motes when the sky is dark. */
  dark?: boolean;
  /** Its own ground tiles instead of `ground`; the thin platforms are `<ground>-platform`. */
  ground?: string;
  /** Leaves in the wind, and behind the feet of a hero who runs (systems/Leaves.ts). */
  leaves?: boolean;
  /** Thick fog hides what is not close to the hero (systems/Fog.ts). */
  fog?: boolean;
}

/** Payloads for the global event bus. Add your own events here. */
export interface GameEvents {
  'coins:changed': { coins: number };
  'lives:changed': { lives: number };
  'score:changed': { score: number };
  'level:started': {
    levelId: string;
    name: string;
    hint?: string;
    lives: number;
    coins: number;
    score: number;
  };
  'level:complete': { levelId: string; coins: number; score: number; lives: number };
  'game:over': { levelId: string; coins: number; score: number };
  toast: { text: string };
  /** HP, coins, gems or abilities changed (RunState). */
  'run:changed': Record<string, never>;
  /** `waiting`: a shadow fights for him, so his bar makes room for the shadow's. */
  'boss:hp': { name: string; hp: number; max: number; waiting?: boolean };
  'boss:woke': { id: string };
  'boss:defeated': { id: string; shadow: boolean };
  'tuning:changed': { key: string; value: number };
}

/** Result handed to the ResultScene. */
export interface RunResult {
  outcome: 'complete' | 'gameover';
  levelId: string;
  coins: number;
  score: number;
  lives: number;
}
