# Progress Tracker

> Read this first. It shows exactly where work stopped. The plan is in [PLAN.md](PLAN.md).
> This file is local only (gitignored) and must not be committed.

**Current branch:** `fix/combo_revamp` (based on `dev`, unmerged)
**Last check:** 2026-12-21 — `npm run check` green (46 unit tests, build passes)

Legend: `[ ]` not started · `[~]` in progress · `[x]` done · `[blocked]` waiting on team input

---

## Current workstreams (post-merge plan)

### [~] Combo revamp (PLAN §4, `fix/combo_revamp`)
- [x] `ComboStep` fixed windows 200–500 / 500–900 / 900–1500 / 0–0 ms; quick / combo 1–3 mapping documented in `src/content/player.ts`
- [x] Pure `src/systems/ComboChain.ts`: fixed-timeline windows, animation queue, invalid-press cancel flag, Space reset, `remainingWindowMs`
- [x] `Hero`, `InputManager`, animations wired to `ComboChain`; 75% move/jump while a window is open; hurt/dodge/death cancel and clear the queue
- [x] Unit tests in `tests/unit/combo.test.ts` (14 tests); README combo section updated
- [x] Removed temporary on-screen `COMBO WINDOW` debug HUD, its `combo:window` event, and `comboWindowRemainingMs` plumbing
- [x] `npm run check` green (typecheck, validate, 46 unit tests, build)
- [ ] Browser playtest of combo feel and hit timing (rolls into PLAN §5.4 attack responsiveness)
- [ ] Commit cleanup and merge `fix/combo_revamp` into `dev`

### [ ] AI bonus — dynamic dialogue (PLAN §3)
- [ ] Not started: `src/ai/dialogue.ts`, boss/captive prefetch, `I` toggle, tests, README

### [ ] New post-playtest steps (PLAN §5)
- [ ] **1. Better maps** — [blocked] waiting for team map skeletons; then write `src/levels/{hub,ghat,grove,thicket,keep}/*.json` (see PLAN §5.1)
- [ ] **2. Updated enemy sprites (mobs + bosses)** — [blocked] waiting for team sprites; wire `src/core/creatures.ts`, `ASSET_MANIFEST`, `Boss.ts`/animations (see PLAN §5.2)
- [ ] **3. Remove stomping** — remove stomp branch in `GameScene.handleEnemy`, `stompBounce` tuning, `Player.bounce()` if unused, docs/README wording (see PLAN §5.3)
- [ ] **4. Attack responsiveness** — playtest-driven timing/registration, hitbox/range tuning; update combo tests/README (see PLAN §5.4)
- [ ] **5. Fix rats** — [blocked] depends on step 2 and keep/remove rat decision; retune or remove Rat + `son2` art check (see PLAN §5.5)
- [ ] **6. Death counter** — expose `run.deaths` in HUD / feedback; tests/README (see PLAN §5.6)
- [ ] **7. Combo-window sound cue** — play once when a combo window opens, audio-less-safe via `playSfx` (see PLAN §5.7)

Next up that is not blocked: steps 3, 6, and 7; prep step 1/2 integration once skeletons/sprites arrive.

---

## Historical tracker (pre-merge lanes; kept for reference)

> The lane board, checkpoints, and lane sections below are from the earlier parallel development phase and no longer reflect the current post-merge plan.

---

## Lane board

Fill in your name when you take a lane. Update **Now** whenever you start a new WP.

| Lane | Owner | Now on | Branch | Status |
| :--- | :--- | :--- | :--- | :--- |
| A: Combat | _name_ | A1 | `feat/a1-combat-core` | [~] |
| B: Hub and economy | _name_ | B1 | `feat/b1-run-economy` | [ ] |
| C: Levels and bosses | _name_ | C1 | `feat/c1-boss-framework` | [ ] |
| D: Art, audio and AI | _name_ | D1 | `feat/d1-hero-art` | [ ] |

## Checkpoints

| Time | Checkpoint | Status | Notes |
| :--- | :--- | :--- | :--- |
| T+0:20 | Step 0: hub merged, contracts frozen | [ ] | |
| T+0:45 | CP1: combat core, save v2 + death rule, boss base, hero art | [ ] | |
| T+1:10 | CP2: full loop Hub → Ghat → die/win → Hub, rescue → shop → buy | [ ] | |
| T+1:35 | CP3: all levels + Haradhon + ending, portal gating, SFX | [ ] | |
| T+1:45 | Feature freeze | [ ] | |
| T+2:00 | Submission (B5) | [ ] | |

---

## Done before the split

### [x] WP 0.1 Foundation and placeholders (`feat/wp0.1_foundation`)
- [x] Asset manifest `src/config/assets.ts` with generated-placeholder fallback
- [x] Preload wiring loads only the files that exist (via `import.meta.glob`, no 404s)
- [x] `src/content/story.ts` (names, lines, shop text placeholders)
- [x] Themes `hub`, `water`, `grove`, `thicket`, `castle` (+ optional `bg` image, dark-sky motes)
- [x] Title subtitle "The Curse of Haradhon" + tagline (Decodify name unchanged)
- [x] Root `entities/` drop folders (one per entity) + `src/assets/`
- [x] Vitest `pool: 'threads'` (default `forks` pool crashes on Node 26)
- [x] `npm run check` green

### [~] WP 2.2a Hub level and portals (`feat/wp2.2-hub-level`, not yet merged)
- [x] Hub art 2880x540 (48:9): campsite / 3 rundown shops / 4 portals (I open with a Drowned Ghat preview, II–IV broken mirrors). Rebuild: `python3 entities/backgrounds/build_hub.py`
- [x] `hub-shops-open.png`: shop screen with the shops open, no shopkeepers
- [x] `hub.json` (`src/levels/hub/`), world-space painted background (`Theme.bgWorld`), layout in `src/config/hub.ts`
- [x] `portal` entity: stand in it, press **F** to travel; `locked` portals show a sealed toast. Portal I → `1-1` for now
- [x] Validator accepts portals instead of a goal; unit test added
- [x] Hub is always unlocked and is the 3rd card on Level Select (`1-1` stays first for the e2e test)
- [x] `npm run check` green (26 unit tests); played in Chrome: spawn, edge walls, F at Portal I starts `1-1`, F at II–IV shows the sealed toast, no console errors
- [ ] Commit and merge into `dev` (Step 0)

Files changed on this branch:

| File | Change |
| :--- | :--- |
| `entities/backgrounds/build_hub.py` | New. Composes the hub art from the GandalfHardcore pack (needs Pillow, numpy, scipy) |
| `src/assets/backgrounds/hub.png` | New. 2880x540 hub art, shops rundown |
| `src/assets/backgrounds/hub-shops-open.png` | New. 960x540 shop screen with the shops open |
| `src/config/assets.ts` | Manifest key `bg-hub-shops-open` |
| `src/config/hub.ts` | New. Pixel layout: spawn, shop centres, portal centres, shop screen x |
| `src/config/theme.ts` | `hub` theme: daylight colours, `bgWorld: true` |
| `src/types.ts` | `Theme.bgWorld` |
| `src/core/background.ts` | World-space bg (scrolls with the level, native size); `paintsFloor()` |
| `src/systems/LevelManager.ts` | Skips drawing solid/one-way tiles when the bg paints the floor (bodies still built) |
| `src/levels/hub/hub.json` | New. 90x16 tiles, invisible edge walls, spawn at the campfire, 4 `portal` objects |
| `src/levels/worlds.ts` | Hub added to the Level Select list |
| `src/systems/SaveManager.ts` | `hub` unlocked by default |
| `src/entities/Portal.ts` | New. Invisible trigger + prompt ("Press F to enter" / "The mirror is shattered") |
| `src/content/index.ts` | Registers `portal` (`level`, `name`, `locked`) |
| `src/systems/InputManager.ts` | Interact key **F**: `input.consumeInteract()` |
| `src/scenes/GameScene.ts` | `portals` group; `updatePortals()`: prompt, F travels (flash + fade, `startRun`), sealed toast |
| `src/utils/validateLevel.ts` | A level needs a `goal` **or** a `portal` |
| `tests/unit/validateLevel.test.ts` | Test: hub with portals and no goal is valid |
| `PLAN.md`, `PROGRESS.md` | Parallel lanes, contracts, hub decisions |

## Step 0: contracts (WP 0.2, `feat/wp0.2-contracts`, one person)

See PLAN §6.1 for the exact names.
- [ ] `feat/wp2.2-hub-level` merged into `dev`
- [ ] Ids in `types.ts`: `ShopId`, `WeaponId`, `SkillId`, `SonId`; level ids `hub`, `ghat`, `grove`, `thicket`, `keep`
- [ ] `SaveData` v2 type (fields only; Lane B implements)
- [ ] New `GameEvents` (`player:hp`, `player:died`, `gold:changed`, `enemy:killed`, `npc:rescued`, `boss:defeated`, `boss:hp`)
- [ ] `src/entities/Damageable.ts` interface
- [ ] `src/config/stats.ts` with `getHeroStats()` stub
- [ ] `src/content/index.ts` split into `combat.ts` / `hub.ts` / `world.ts`
- [ ] `npm run check` green, merged to `dev`, team told

---

## Lane A: Combat

### [~] A1 Hero combat and dodge (`feat/a1-combat-core`)
- [x] `Hero` subclass via `createPlayer` (`src/entities/Hero.ts`)
- [x] Controls: arrows move, W/Up/Z jump, Space attacks (A/S/D no longer move)
- [x] Sequence combo: Space 1_atk → A 2_atk → S 3_atk → D sp_atk; next key counts during the swing (queued) or recovery; wrong keys ignored. Data in `PLAYER_SPEC.combo`
- [~] Hit areas per step on impact frames; a hit defeats the enemy for now (switch to `Damageable` HP)
- [x] Damage: a hit stuns the hero for the `take_hit` animation (no control, knockback slows on the ground), then blinks while invulnerable
- [x] Death: `death` animation where he stands, then fade; the level waits for it before restarting / game over (also on the last life lost to an enemy)
- [ ] Weapon table `src/config/weapons.ts` (Sword, Dagger, Bow, Spear)
- [ ] Dodge: cooldown, charges, i-frames (config-driven)
- [ ] Player HP (emits `player:hp`), HUD HP bar + dodge pips
- [ ] Stats read from `getHeroStats()`
- [ ] `npm run check` green

### [ ] A2 Enemies with HP (`feat/a2-enemies`)
- [ ] `Enemy` implements `Damageable`: HP, hurt flash, knockback, contact damage
- [ ] `enemy.bat` (flying swoop)
- [ ] `enemy.rat` (ground charger)
- [ ] `enemy.slime` (hop / split)
- [ ] `enemy.mimic` (ambush)
- [ ] Unit tests (damage and combo logic)
- [ ] `npm run check` green

### [ ] A3 Gold drops (`feat/a3-gold`)
- [ ] `gold` entity + drop on `enemy:killed`
- [ ] Adds to carried gold via `gameState.addGold()` (stub until B1)
- [ ] `npm run check` green

### [ ] A4 Bow and spear feel (`feat/a4-weapons`)
- [ ] Arrow projectile
- [ ] Spear reach, per-weapon tuning
- [ ] Throwables (optional)

## Lane B: Hub and economy

### [ ] B1 Save v2, run state, death rule (`feat/b1-run-economy`)
- [ ] SaveManager v2 + migration from v1 (bank, skills, rescued, freedSons)
- [ ] Run state: carried gold, equipment, `addGold()`
- [ ] Death rule: lose equipment, 10% gold to bank, return to Hub
- [ ] `getHeroStats()` applies purchased skills
- [ ] Unit tests (death rule, migration)
- [ ] `npm run check` green

### [ ] B2 Title → Hub and portal gating (`feat/b2-hub-flow`)
- [ ] Title starts the Hub; Level Select + `U` still work
- [ ] Portal targets: I `ghat`, II `grove`, III `thicket`, IV `keep`
- [ ] Portals open as sons are freed; IV after all three
- [ ] Opened portals show a level preview (art from Lane D)
- [ ] Hub hint in `story.ts` says F, not UP
- [ ] `npm run check` green

### [ ] B3 Rescue and shopkeepers (`feat/b3-rescue`)
- [ ] `npc.captive {shop}` rescue → `npc:rescued` → save
- [ ] Rescued shop draws its slice of `bg-hub-shops-open` (positions in `src/config/hub.ts`)
- [ ] `npc.shopkeeper` behind the counter of each open shop
- [ ] `npm run check` green

### [ ] B4 Shops (`feat/b4-shops`)
- [ ] `ShopScene` overlay (F at a shopkeeper)
- [ ] Speed shop (skills + weapon)
- [ ] Damage shop (skills + weapon)
- [ ] Health shop (skills + weapon)
- [ ] `src/config/shops.ts` prices and effects; pay from bank + carried gold
- [ ] Purchased skills apply to the hero
- [ ] `npm run check` green

### [ ] B5 Submission (`docs/b5-submission`)
- [ ] README summary: levels, mechanics, controls, credits (art licences), offline AI behaviour
- [ ] `npm run check` exit 0
- [ ] Fresh-tab full playthrough (Hub → Ghat → … → Haradhon)
- [ ] `U` unlock verified on Level Select
- [ ] Demo video recorded (2–5 minutes)

## Lane C: Levels and bosses

### [ ] C1 Boss framework (`feat/c1-boss-framework`)
- [ ] `Boss` base implementing `Damageable`: HP bar (`boss:hp`), phases, data-driven patterns
- [ ] Arena lock + defeat → `boss:defeated {son}` + story text → Hub
- [ ] `npm run check` green

### [ ] C2 Level 1: The Drowned Ghat (`feat/c2-level-ghat`)
- [ ] `ghat` layout + water theme
- [ ] Water hazard mechanic
- [ ] Captive NPC → Speed shop
- [ ] Son 1 boss
- [ ] Remove starter `1-1`/`1-2`; e2e smoke test uses `ghat`; Portal I → `ghat`
- [ ] `npm run validate` + check green

### [ ] C3 Level 2: The Pale Grove (`feat/c3-level-grove`)
- [ ] `grove` layout + grove theme
- [ ] Level mechanic / hazard
- [ ] Captive NPC → Damage shop
- [ ] Son 2 boss
- [ ] `npm run validate` + check green

### [ ] C4 Level 3: The Black Thicket (`feat/c4-level-thicket`)
- [ ] `thicket` layout + thicket theme
- [ ] Darkness / limited vision + thorns
- [ ] Captive NPC → Health shop
- [ ] Son 3 boss
- [ ] `npm run validate` + check green

### [ ] C5 Haradhon's Keep and the ending (`feat/c5-final-boss`)
- [ ] `keep` castle level
- [ ] Multi-phase Haradhon boss
- [ ] `EndingScene` + credits
- [ ] `npm run check` green

## Lane D: Art, audio and AI

### [~] D1 Hero art (`feat/d1-hero-art`)
- [x] Fire knight → `hero` sheet (`src/assets/hero/hero.png`, 28 frames of 100x68, 1x scale) built by `python3 entities/hero/build_hero.py`
- [x] Idle (8), run (8), jump-up (3), fall (3), hurt (6) in `PLAYER_SPEC`; per-animation frame rates (`frameRates`)
- [x] Old canvas-drawn hero removed from `textures.ts`
- [x] Collision box 18x40 (torso + legs); spawn stands the box on the floor (`createPlayer`). **Lane A:** body is taller than one tile now
- [x] Attack frames (1_atk, 2_atk, 3_atk, sp_atk) in the same sheet: now a 16-column grid of 216x108 frames
- [x] Death frames (13) in the sheet
- [ ] roll (dodge), defend frames: pack when the dodge needs them

### [ ] D2 Enemy art (`feat/d2-enemy-art`)
- [ ] Bat, Rat, Slime, Mimic → `enemy-*` keys in the manifest

### [ ] D3 Level art (`feat/d3-level-art`)
- [ ] `bg-water`, `bg-grove`, `bg-thicket`, `bg-castle`
- [ ] Theme tiles
- [ ] Portal previews for II–IV when opened (for B2)

### [ ] D4 Sound (`feat/d4-audio`)
- [ ] Synth SFX (slash, hit, dodge, gold, portal, boss) driven by events
- [ ] `M` mute (persisted)
- [ ] Music loop (optional)

### [ ] D5 Juice (`feat/d5-juice`)
- [ ] Hit-stop, screen shake, damage numbers

### [ ] D6 AI dialogue, optional (`feat/d6-ai-dialogue`)
- [ ] Boss/NPC taunts via `askLines` using run stats
- [ ] Authored fallback lines; verified with the gateway off

---

## Handoff log

Add newest entries at the top. One line per finished WP: what changed, anything unfinished, gotchas, and who needs to know.

| Time | WP | Branch | Notes |
| :--- | :--- | :--- | :--- |
| T+0:45 | A1 (part) | `feat/a1-combat-core` | Hero damage + death. `Player.hurt` stuns for the hurt animation (`isStunned()`), `Player.kill` plays `anims.death` and fades (falls back to the old pop if a spec has no death frames). `GameScene.playDeath(retry)` waits `player.deathDurationMs`; enemy hit on the last life now plays the death too (was an instant game over). **Lane B:** hook the death rule (return to Hub, bank 10%) into `playDeath`. |
| T+0:35 | A1 (part) | `feat/a1-combat-core` | New controls: arrows move, W/Up/Z jump, Space attack, A/S/D continue the combo in sequence (`input.consumeCombo()`). `Hero` (`src/entities/Hero.ts`) runs the combo from `PLAYER_SPEC.combo` (swing/recover frames, frame rate, hit frames, hit area). Hero sheet is now 216x108 frames in a 16-column grid (body offset 99/68). Hits call `enemy.kill()` until enemies get HP. Touch controls have no attack button yet. Branched from `feat/d1-hero-art`. |
| T+0:25 | D1 (part) | `feat/wp2.2-hub-level` | Fire knight is the hero: strip from `build_hero.py`, frames centred on the body so flipX keeps him in place, 1x art (~44 px tall: fits the 46 px shop doors). `PlayerSpec.frameRates` added; fall anim loops. `createPlayer` aligns the body's feet with the spawn tile's floor. Title hero scale 3 → 2. Attack/roll/defend/death frames still unpacked (for A1). |
| T+0:15 | Planning | `feat/wp2.2-hub-level` | PLAN/PROGRESS reorganised into four parallel lanes (A combat, B hub/economy, C levels/bosses, D art/audio/AI) with Step 0 contracts, file ownership and checkpoints. Old WP numbers map to lanes in PLAN §6. |
| T+0:10+ | 2.2a | `feat/wp2.2-hub-level` | Hub art + playable `hub.json` (3rd card on Level Select, always unlocked). Theme `bgWorld`: bg image scrolls with the world and tiles are not drawn (only if the PNG exists). `portal` entity (`src/entities/Portal.ts`): stand in it + press F (`input.consumeInteract()`) to travel to its `level`; `locked` portals show a sealed toast. Portal I points at `1-1` until `ghat` exists. Validator accepts portals instead of a goal (hub). Shop/portal pixel positions in `src/config/hub.ts`, mirrored in `build_hub.py` LAYOUT. Open shops: draw `bg-hub-shops-open` at x=960, crop per shop. Pack licence forbids redistributing raw files: keep `All Background Images/` out of the public repo. |
| T+0:10 | 0.1 | `feat/wp0.1_foundation` | Asset manifest + auto-load from `src/assets/`, 5 themes, `story.ts`, title text, `entities/` drop folders, vitest pool fix. Starter levels 1-1/1-2 kept until the Hub lands. |
| T+0:00 | Planning | `dev` | PLAN.md and PROGRESS.md created. No code changes yet. |
