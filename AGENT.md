# AGENT.md — Project Orientation

**Decodify: The Curse of Haradhon** is a 2D roguelike action platformer built with **Phaser 3 + TypeScript + Vite** for the **Decode December: Online Preliminary Hackathon**.

Use this file for the codebase mental model. Use the other docs for planning and behavior:

1. **`PLAN.md`** — locked decisions, workstreams, and current phase requirements.
2. **`PROGRESS.md`** — what is done, in progress, blocked, or waiting on team input. Check its top section first.
3. **`README.md`** — player-facing features, controls, credits, and scripts. Update it for player-visible changes.
4. **`docs/*.md`** — starter guides and format references. Read-only: do not edit anything under `docs/`.

`PLAN.md` and `PROGRESS.md` are local planning trackers; keep edits local per `PLAN.md` §0.

---

## Stack and commands

- Node **>= 22.12**, Phaser **3.90**, Vite **8**, TypeScript **5.9** (strict, path alias `@/*` → `src/*`), Vitest **5**, Playwright, Prettier.
- `npm run dev` — Vite dev server on port 5173 (optional `/llm` proxy for AI config).
- `npm run validate` — validate all level JSON.
- `npm run typecheck` — `tsc --noEmit`.
- `npm test` — unit tests in `tests/unit/`.
- `npm run test:e2e` — Playwright smoke tests (requires `npx playwright install chromium` once).
- `npm run build` / `npm run preview` — production build to `dist/` / serve it.
- `npm run check` — submission gate: identity/secret checks + validate + typecheck + tests + build. Must pass before handoff.
- `npm run format` — Prettier.

## Repository map

```text
src/
  main.ts                 Phaser config, scene registration, window.__DECODIFY__
  types.ts                Framework-free shared types (LevelDef, Theme, GameEvents, RunResult)

  config/                 Game constants, physics tuning, themes, run/ability numbers,
                          asset manifest, hub pixel layout
  content/                Entity factory registration, PLAYER_SPEC hero/combo data, BOSSES boss
                          art/numbers/moves, STORY text
  core/                   EventBus, entity Registry, animations, creature strips/placeholders,
                          generated textures, audio, backgrounds, portal previews
  data/legend.ts          Tile character → TileKind helpers
  levels/                 WORLDS registry + level JSON (hub, ghat, grove, thicket, keep)
  entities/               Player/Hero, Enemy, enemies/Creatures, Boss, Haradhon, Captive, Npc,
                          Portal, pickups, hazards, springs, moving platforms
  scenes/                 Boot/Preload/Title, Game, Hud, LevelSelect, Pause, Result,
                          Shop, Talk, Ending
  systems/                RunState, GameState, SaveManager, InputManager, ComboChain,
                          BossBrain, BossPhases, BossLines, Arena, LevelManager, HubShops, HubPeople, Villagers, Fog, Darkness, Leaves, Approach
  ai/client.ts            Optional OpenAI-compatible client (ask/askJson/askLines)
  ui/                     Button, HealthBar, SpeechBox, TouchControls, TuningPanel
  utils/                  math helpers, validateLevel

scripts/                  validate-levels.ts, verify-submission.ts
tests/unit/               Vitest unit tests
tests/e2e/smoke.spec.ts   Playwright smoke tests
public/audio/             Optional audio files
```

## Architecture mental model

- **Boot flow:** `BootScene` creates generated placeholder textures, loads tuning overrides, then `PreloadScene` loads discovered assets/audio, registers hero/creature animations, and starts `TitleScene`. Title starts a fresh run in `Game` (`hub`); Level Select builds cards from `WORLDS` and starts `Game` for the chosen level.
- **`GameScene`** is the level runtime: resolves theme/background → `LevelManager` builds tiles, merged collision bodies, and objects → creates the player via `createPlayer` → adds optional hub shops, people and fog → wires collisions/input → launches parallel `HudScene`. It owns transitions for portal travel, death, level clear, and the ending.
- **`HudScene`** is a parallel scene that listens on the global typed `bus` (`src/core/EventBus.ts`) and renders `run` state (the hero's health with `HealthBar`), boss bars (a second one at the top for a boss who waits while a shadow fights for him), toasts, and touch controls. Scenes never rely on each other's Phaser events for cross-scene communication.
- **Global singletons:** `run` (`src/systems/RunState.ts`, roguelike run state), `gameState` (legacy starter state for lives/score/per-level coins), `save` (`SaveManager`, `localStorage` progress), `input` (`InputManager`), `bus` (`EventBus`), and mutable `TUNING` (`src/config/physics.ts`).
- **Levels:** JSON files follow the schema in `src/types.ts` and `docs/LEVEL_FORMAT.md`: `map` characters map through `legend` to tile kinds (`solid`, `oneway`, `spike`, `spring`, `water`, `thorns`); `objects` are spawned via `createEntity` using factories registered in `src/content/index.ts` and `src/content/world.ts`. `lastDrop` names the last tile before a long drop to the boss: `src/systems/Approach.ts` lets the camera look down there (the sums are in the Phaser-free `lookDown.ts`) and fades the music out below, and the `boss:woke` event starts Haradhon's track. `strays` keeps a slime within that many tiles of its place, so that a horde does not pile up. The Phaser-free `src/systems/runs.ts` makes the collision bodies: one per run of tiles in a row, and only with faces that lie open. A face between two tiles would catch a hero who presses against a wall, and let him climb it. So nothing holds a body that is put inside the ground: put it on top. Object coordinates in JSON are tile units; `LevelManager` converts them to pixel centers before calling factories.
- **Entities:** `Player` handles movement/jump/hurt/death physics; `Hero` extends it with the combo chain, the skills, hitboxes, and hit registration. `Enemy` is the base for creatures and bosses. `Boss` acts out the moves in `BOSSES` (`src/content/bosses.ts`), which the Phaser-free `BossBrain` plays step by step, and shows where they will land with a `HitZone` drawn from the same numbers as the hit; it waits by the level's captive if there is one, never leaves the flat ground found by `Arena`, and emits HP/defeat events (a `shadow` is the same boss, faster and with more health, placed by `Revisit` in cleared levels) that `GameScene` turns into captive rescue, rewards, and progression. `Haradhon` extends `Boss`: the Phaser-free `BossPhases` holds his health at each mark in `BOSSES.haradhon.phases` until he has played his answer, which is to call the shadow of a son (a `Boss` with the role `summoned`) or to strike from the dark (`Darkness`). What a boss says when his fight begins depends on how often the hero died: `run.foe` is the boss whose fight is on, `run.deathsTo` counts the deaths per boss, and `BossLines` picks the line from `opens` in `src/content/story.ts`. Every hit carries its place in the hero's combo (`combo` in `Enemy.hit`): A, S and D break a boss's swing through `BossBrain.cancel`, after which `wary` keeps his next move from being another swing. In a combo that did so, S and D do what `BREAKING` in `Boss.ts` says (a long stun, a throw); any other hit is a plain `HIT`. An `untouchable` enemy neither takes nor deals damage.
- **Speech:** what someone says during play stands in a `SpeechBox` (`src/ui/SpeechBox.ts`) over his head. It goes where he goes, but not off the screen, gives way to the side if he is too high up, and stays where he was last seen once he is out of sight, so it never tells where Haradhon hides in the dark. What the game itself has to say goes to the HUD, as a `toast` on the bus.
- **Skills:** `SKILLS` in `src/config/run.ts` lists what each skill does per level and what the upgrades cost, `SHOP_SKILL` which shop sells it, and `LEVEL_REWARD` which level opens that shop. `run.skill(id)` gives the present value, or `undefined` until it is learned; `Hero` reads it every time it matters, so an upgrade counts at once. `clearLevel` teaches a skill, and so does `enterLevel` for the levels before the one entered (Level Select, judge mode). The dash (`DASH` in `src/config/physics.ts`) protects from nothing, and `Hero.hurt` ends it. After a hit two clocks run: `isInvulnerable` against enemies, which the skill makes longer, and `defiesHazards` against spikes, water and thorns, which stays at `TUNING.invulnMs`, because the Grove's brown spikes are only a little longer than he can get in that time. `ComboChain.rate` speeds up attacks but not the windows, which count from the key press.
- **People in the village:** the Phaser-free `Villagers` says who stands where, what he says by himself (`remark`) and what `F` does, all from `run`; the lines are in `STORY.people`. A `story` is told page by page over his head, a `talk` opens a window in which the hero can answer (`TalkScene`, which shares it with `ShopScene` through `PanelScene`; both open from a `HubSpot`). `VILLAGERS` live there. `VISITORS` come and go: each time the hero comes home `drawVisitors` picks up to three of those who may come by now, first the ones whose story he has not heard to the end (`run.heard`). `HubPeople` draws them all, and lets only one speak at a time. To add someone, add his lines to `STORY.people`, an entry to `VILLAGERS` or `VISITORS`, his place to `HUB.people` and his strip to `CREATURES`. The gambler's bet is `run.bet`. One on a shadow is won by `beatShadow`, and lost by `enterLevel` when the hero is back in the village without a win, or anywhere once he ran from a shadow that was awake. One on a stage (`bet.stage`; he offers the one in `run.dare`, if there is any) is won by `clearLevel`, and lost by the first `enterLevel` after he went in. The rates are `WAGER` in `src/config/run.ts`.
- **Pure logic:** keep timing/state worth unit testing in Phaser-free modules under `src/systems/` (e.g. `ComboChain`, `RunState`), not inside scenes. Level JSON validation lives in `src/utils/validateLevel.ts` and `scripts/validate-levels.ts`.
- **Assets:** files under `src/assets/**` are discovered via `import.meta.glob` in `src/config/assets.ts`; missing art falls back to generated placeholders. Creature strips are described by `CREATURES` in `src/core/creatures.ts` (one with `glowOf` has no file: it is painted at the start, from another strip and a glow), boss sheets (one row per animation) by `BOSSES` in `src/content/bosses.ts`; a shadow sheet `<boss>-shadow.png` has the same layout. Every ground tile is a frame of `tiles/ground.png`, chosen from its eight neighbours by the Phaser-free `src/systems/ground.ts`, so edges fit any map; a theme can name its own sheet in `ground` (the Grove's autumn grass), with its thin platforms in `<ground>-platform`. A theme with `layers` (`src/config/theme.ts`) gets painted strips that scroll at their own speeds; each is cut to the rows it paints, because empty ones cost as much to draw, and if one file is missing the stage falls back to shapes. The previews in the village's portals show the same strips. `leaves` in a theme lets leaves fly against the hero and whirl up behind him at full speed (`src/systems/Leaves.ts`). `fog` in a theme hides all but what is close to the hero: `src/systems/Fog.ts` draws it cell by cell from the numbers of the Phaser-free `mist.ts` and a pattern that repeats (`thicket/fog.png`), and lets the trunks of the backdrop show in it. The title shows the backdrop of the Keep. `{ "type": "decor", "kind": "torch" }` places a picture `decor-<kind>` that only stands there (`src/entities/Decor.ts`). Optional audio in `public/audio/` is loaded in `BootScene.ts`; `playSfx`/`playMusic` in `src/core/audio.ts` no-op when the key is absent, and `M` toggles persisted mute.
- **AI:** `src/ai/client.ts` is the only AI transport today. It reads endpoint/key/model from Vite env (`.env.example`), fails silently with `null`, and is reached in dev through the `/llm` proxy in `vite.config.ts`. Runtime AI behavior, if added, must never block the game loop.

## Non-obvious gotchas

- **Run state vs old state:** use `run` (`RunState`) for run economy, HP, abilities, deaths, cleared levels, and judge mode. `gameState` is retained legacy starter state for lives/score/per-level counters; do not add Save v2 or conflicting state contracts.
- **Leaving a stage:** `run.enterLevel` remembers coins and gems on arrival. Any new way to restart or leave a stage unfinished must call `run.abandonLevel()`, or its coins can be farmed.
- **Health after a death:** `run.die()` leaves him at 0, so that the bar stays empty while he dies. `GameScene.create` heals him in the village, the only place a death leads to.
- **Scene cleanup:** unsubscribe `bus` handlers and scene/input listeners on scene `shutdown` (see `HudScene`, `GameScene`, `Portal`, `Npc`); scenes restart often (death, retry, portal travel, judge mode).
- **Scenes expose `window.__DECODIFY__`** for Playwright/devtools; e2e tests use it to inspect/start scenes. Existing e2e assumptions include level ids `hub`, `ghat`, `grove`, `thicket`, `keep` and Level Select judge unlocking.
- **Level Select layout** is sized for the current five cards (Hub + four worlds); update it and tests if level count changes.
- **Test/port quirks:** `vitest.config.ts` uses `pool: 'threads'` because `forks` can fail on newer Node releases. Playwright builds and previews on port `4317`.
- **Assets/audio absence must stay safe:** missing files must not produce broken loads or crash boot. Add new assets through the manifest or `CREATURES` rather than hard-coded paths.
- **Strict TypeScript:** `noImplicitOverride` and `noFallthroughCasesInSwitch` are on; use `override` when overriding base methods.
- **Level edits:** every level must pass `npm run validate`; gameplay-critical placements (hub portals tied to `src/config/hub.ts`, captives, bosses, exits) must remain reachable.
- **Audio:** prefer `playSfx` over raw `scene.sound.play` so missing audio remains a silent no-op.
- **Tuning panel:** `` ` `` / `~` opens the live physics panel; mutable `TUNING` values persist locally via `decodify.tuning.v1`. Never write an upgrade into `TUNING`, or the panel saves it: the speed ability is applied in `Hero.moveSpeed`.

## Verification

- Run `npm run check` before handing off.
- After level JSON changes, run `npm run validate` and playtest the affected level.
- Unit-test pure logic changes in `tests/unit/`; update tests and `README.md` when timings, controls, or visible behavior change.
- Use `npm run test:e2e` for smoke coverage after installing Chromium.
- Check the top of `PROGRESS.md` before starting and update it/`PLAN.md` locally when a planned phase changes state.
