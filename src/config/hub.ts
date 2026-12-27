/**
 * Hub art layout, in world pixels. Matches the painted `bg-hub` image; if the
 * art is repainted, update these positions with it.
 *
 * The art is 2880x540 (48:9): three 960-wide screens.
 *   0-960     campsite, where the player spawns (after a death: `wakeX`)
 *   960-1920  the three shops (rundown in `bg-hub`)
 *   1920-2880 four portals: I is open (The Drowned Ghat), II-IV are broken mirrors
 *
 * `bg-hub-shops-open` is a 960x540 copy of the shop screen with the shops open.
 * Draw it at x = SHOP_SCREEN_X over `bg-hub`; crop it to one shop's span to
 * open shops one at a time. Shopkeepers stand behind each counter.
 */
export const HUB = {
  width: 2880,
  height: 540,
  floorY: 480,
  spawnX: 420,
  /** Where he wakes after a death: past the shops and before the portals, clear of both triggers. */
  wakeX: 1928,
  shopScreenX: 960,
  /** Where the villagers stand, clear of the shops, the portals and `wakeX`. */
  people: {
    beforeShops: 1010,
    afterShops: 1868,
    /** At the campsite: by the clothesline, the fire and the chopping block. */
    guide: 350,
    storyteller: 560,
    fencer: 795,
    /** By the rocks where he wakes. */
    gravedigger: 1970,
    /** Beside the portal to each stage. */
    watcher: { ghat: 2150, grove: 2205, thicket: 2443, keep: 2665 },
    /** Those who come and go: under the trees, and in twos between the shops. */
    visitors: { trees: [860, 940], speed: [1262], damage: [1318, 1562], health: [1622] },
  },
  /** Shop centre x and the half-width of its building (sign and awning included). */
  shops: {
    speed: { x: 1140, halfWidth: 112 },
    damage: { x: 1440, halfWidth: 112 },
    health: { x: 1740, halfWidth: 112 },
  },
  /** Portal centres; each arch is 112 wide and 188 tall, standing on the floor. */
  portals: [2060, 2290, 2520, 2750],
  /**
   * Levels whose sneak peek is painted into the art (portal I). The others are
   * broken mirrors; when they open, `core/portalPeek` draws their peek.
   */
  paintedPeeks: ['ghat'] as readonly string[],
} as const;
