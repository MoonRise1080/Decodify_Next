# Decodify: The Curse of Haradhon (Execution Plan)

> This file and `PROGRESS.md` are local planning trackers. Do not stage or commit them.
> `.gitignore` stays as-is per the team decision.
>
> The game is already merged into `dev` (hub, four levels, bosses, shops, combat, art, audio). This plan covers the remaining work agreed after the merge, including the new post-playtest steps in §5.

---

## 0. Locked decisions

1. **Use `RunState` as-is.** `src/systems/RunState.ts` is the single source of truth for the run: coins, gems, HP, ability levels, `cleared`, `deaths`, judge mode (`allOpen`, `invincible`). Do not add Save v2, migrations, `getHeroStats()`, `Damageable`, or the old four-weapon/skill contracts from the earlier lane plan. All new code reads `run`.
2. **Implement the AI bonus as dialogue only.** No generated-level button in this pass; see §3.
3. **Keep `PLAN.md` and `PROGRESS.md` local.** Do not delete them or commit them. Leave `.gitignore` as-is.
4. **Keep the hero combo timings in §4 as the baseline.** The playtest-driven attack responsiveness pass in §5.4 may adjust timing, registration, and hitboxes.
5. **Remove stomping entirely** (§5.3). Enemies take damage only from hero attacks.
6. **New assets and map skeletons come from the team.** Step 1 waits for map skeletons; step 2 waits for enemy/boss sprites. Do not invent final layouts or art in advance.

Still-standing hackathon constraints:

- The game stays named **Decodify** (title screen, `index.html`, `README.md` heading, `package.json`).
- The `U` unlock-all / judge-mode shortcut on Level Select keeps working.
- `npm run check` must stay green (identity check, secret scan, validate, typecheck, test, build).
- No API keys in `src/`; never commit `.env.local`.
- The game must boot and finish with the AI server/gateway **off**.
- Do not edit `docs/*.md`. Every level and boss stays reachable via Level Select + `U`.
- Audio-less/asset-less fallbacks still boot cleanly and show no console errors.

---

## 1. Git and repository housekeeping

- Keep `PLAN.md` and `PROGRESS.md` updated locally as work proceeds; do not stage or commit them.
- Leave `.gitignore` unchanged.
- No changes to `docs/*.md`.
- Keep each step on its own branch (or a clearly scoped branch) and merge into `dev` only after `npm run check` is green and the relevant playtest is done.

---

## 2. Run state policy

- `run` from `src/systems/RunState.ts` feeds gameplay, UI, shops, and the AI dialogue context.
- No Save v2 migration, no `getHeroStats()`, no `Damageable` refactor.
- AI prompts must read the live `run` snapshot (coins, gems, deaths, ability levels, cleared levels, HP/max HP).

---

## 3. AI bonus — dynamic dialogue (dialogue only)

**Status:** not started.

**Goal:** AI-generated boss taunts and captive/rescue lines that react to the current run, with authored `STORY` lines as the immediate fallback.

Offline rules:

- Never await a model call in the game loop.
- Keep authored lines as fallback; failures return `null` silently.
- No key in `src/`; use `.env.local` and the existing `/llm` Vite dev proxy.
- Game boots, plays through, and shows no console errors with the gateway off.

### New `src/ai/dialogue.ts` (Phaser-free, unit-testable)

- `buildRunContext()` — snapshot of `run` plus level/boss/villager names from `STORY`.
- `buildBossPrompt(bossId, ctx)` and `buildRescuePrompt(shop, ctx)` — short, in-character, max 2 lines / ≤12 words, referencing run stats (deaths, coins, abilities, cleared levels, retries).
- Sanitizer: strip quotes/markdown, drop blanks, cap lines and word count, reject unusable output.
- `fetchBossTaunt(bossId, ctx)` / `fetchRescueLines(shop, ctx)` — call `askLines` from `src/ai/client.ts`; always return `null` on failure.
- Module-level `enabled` toggle persisted in `localStorage` (`decodify.ai.v1`), transient status `'idle' | 'online' | 'offline'`, helpers `isAiEnabled()`, `toggleAi()`, `getAiStatus()`, `bindAiToggle(scene)`.

### `src/ai/client.ts`

- Add optional `timeoutMs` to `AskOptions` (default remains 25 000 ms); dialogue uses ~6 000 ms.
- Existing `ask` / `askJson` / `askLines` behaviour and endpoint config stay unchanged.

### Prefetch and display

- **Boss (`src/entities/bosses/Boss.ts`):** start the taunt request when the boss is created during level build. On `wake()`, use prefetched AI lines if resolved; otherwise show authored `STORY.bosses[id].intro` immediately and emit a follow-up AI toast only if the response resolves while the boss and scene are still active.
- **Captive (`src/entities/Captive.ts`, `src/scenes/GameScene.ts`):** prefetch rescue lines at level create (keyed by shop). At rescue, use prefetched lines if ready, otherwise authored lines; late responses only apply while the scene is active.
- **Stale guards:** per-instance/request token plus `active` checks so restarts, defeats, or scene changes never write stale text.
- **Marking:** AI-generated toasts carry a visible marker (e.g. `✦ AI · Name: “…”`).

### Discoverability

- Bind unused key **`I`** on Title (`src/scenes/BootScene.ts` → `TitleScene`) and Level Select (`src/scenes/LevelSelectScene.ts`) to toggle AI dialogue; persist the setting.
- Show a status label: `AI dialogue: ON (I)` / `OFF — authored lines (I)`, plus online/offline status after requests.
- Add `I` to the controls hint on Title / Level Select.

### Docs and tests

- Update `README.md`: rewrite "AI features and offline behaviour" for runtime dialogue, gateway setup, `I` toggle, AI marker, and offline fallback; add `I` to the controls table.
- New unit tests for `src/ai/dialogue.ts`: run-context snapshot, prompt content includes stats, sanitizer caps/cleans lines, `null` fallback on failed `askLines`, disabled/toggle behaviour.
- Existing e2e smoke passes with no gateway and no console errors.
- Manual checks: gateway on (marked AI lines, toggle works/persists); gateway off (authored lines, no errors, game completes); restart mid-request shows no stale toast.
- `npm run check` green.

---

## 4. Combo revamp

**Status (2026-12-21):** implemented on `fix/combo_revamp` (unmerged), `npm run check` green. The temporary on-screen combo-window debug HUD has been removed. Remaining: browser playtest of combo feel/hit timing and merge into `dev`. The new attack-responsiveness pass (§5.4) and combo-window sound cue (§5.7) build on this work.

### Target behaviour

| Trigger | Step | Damage | Animation length | Next-key window (fixed timeline after this step's key press) |
| :--- | :--- | :---: | :---: | :--- |
| `Space` | Quick attack (`1_atk`) | 1 | 0.44 s | `A` accepted **0.2–0.5 s** after Space |
| `Space → A` | Combo 1 (`2_atk`) | 2 | 1.0 s | `S` accepted **0.5–0.9 s** after A |
| `Space → A → S` | Combo 2 (`3_atk`) | 3 | 0.667 s | `D` accepted **0.9–1.5 s** after S |
| `Space → A → S → D` | Combo 3 (`sp_atk`) | 4 | 1.125 s | chain ends when its animation finishes |

Rules:

- Attack animations use the configured `frameRate`, `swing` and `recover` frames in `PLAYER_SPEC.combo`.
- Windows are fixed intervals relative to the triggering key press, **independent of animation timing** (they open whether the animation has finished or not).
- Pressing the expected next key inside its window advances the logical chain and **queues** that attack behind the currently playing animation. Queued attacks play in order; each one plays its full animation and lands its hit only when that animation finishes.
- Pressing `A`, `S` or `D` outside its valid window (early, late, wrong expected key, or repeat) sets a canceled flag: the chain can no longer advance, but the active animation and already-queued valid attacks still play out and land their hits. Direction keys are ignored by the combo input.
- **Space (quick attack) is always available.** Pressing it during an active chain breaks the chain, clears the queue and starts a fresh quick attack, cancelling the current animation.
- Taking a hit breaks any combo chain and still applies HP damage (`Hero.hurt` cancels the chain and clears queued attacks; the scene then applies `damagePlayer`). Dodge/death also clear the queue.
- Each step hits each enemy at most once with its existing hitbox and linear damage (1/2/3/4 × damage ability), and only when its attack animation finishes. An animation canceled before finishing (hit taken, dodge, death, or Space) never lands its hit.
- While an attack animation plays the hero is rooted, except while a combo window is open: during the window the hero can move and jump at **75% move speed and 75% jump power** while the attack animation keeps playing. The combo window is not shown on screen.

### Implementation

- **`src/content/player.ts`:** `ComboStep` carries `windowStartMs` and `windowEndMs` (200–500 / 500–900 / 900–1500 / 0–0), keeping `frameRate`, frames, hitboxes, and linear damage. Document the quick / combo 1–3 mapping.
- **New pure `src/systems/ComboChain.ts`** (Phaser-free, unit-testable): logical input windows `[windowStartMs, windowEndMs]` after each step key press, an animation queue (`activeAnim`, `pending`) with a `cancelled` flag, `press(key, time)` returning `{ result, startedStep }` (`result` includes `cancelled` for invalid A/S/D presses) and `update(time)` returning `{ hitSteps, startedSteps, ended }`; animation duration derived as `(swing.length + recover.length) / frameRate * 1000`.
- **`src/entities/Hero.ts`:** drive the combo via `ComboChain`; play queued attack clips in order at their original `frameRate`; register hits from `hitSteps` when each animation ends; root while attacking, let movement/jump run at 75% while the window is open (attack animation keeps playing); keep `currentAttack`, `attacking` and hitbox debug API stable. Dodge/hurt/death cancel and clear the queue.
- **`src/systems/InputManager.ts`:** ordered combo press queue so two quick key presses in one frame are not lost; `clearTransient()` clears it.
- **`src/core/animations.ts` / Hero playback:** full swing+recover clip per step at the original frame rate; animation completion no longer controls movement or combo state.
- **Tests — `tests/unit/combo.test.ts`:**
  - Windows open/close at fixed offsets 0.2–0.5 / 0.5–0.9 / 0.9–1.5 s from the triggering key press, independent of animation timing, mirroring the current `player.ts` values.
  - Valid in-window presses queue behind the playing animation; animations play in order and every hit registers at its own animation end (full four-step chain hits all four steps in order).
  - Invalid A/S/D presses outside the valid window set `cancelled`: later presses are ignored, but active/queued valid attacks still finish and land their hits. Quick attack plays out when A is invalid; Space clears the canceled flag and starts a fresh chain.
  - Space is always available, breaks the chain, clears queued attacks and restarts quick; `cancel()` (hit/dodge/death) clears active + queued attacks with no hits.
  - Windows starting after an animation already finished start the next animation immediately on press; remaining window ms matches the interval.
- **`README.md`:** update combo mechanics/timings description.
- **Verification:** `npm run check` green plus playtest of combo feel and hit timing.

---

## 5. New steps (post-playtest workstream)

Implement in the order below unless a step is blocked on team input. Steps 3, 6, and 7 can start immediately; step 1 waits for map skeletons, step 2 waits for sprites, and step 5 depends on the step 2/rat decision.

### 5.1 Better maps — create JSON from team skeletons

**Status:** waiting on team skeletons.

**Input:** the team provides map skeletons (layout/rooms) for the levels. Do not finalize layouts before those arrive.

**Work:**

- Turn each provided skeleton into engine-ready JSON in `src/levels/{hub,ghat,grove,thicket,keep}/` (`hub.json`, `ghat.json`, `grove.json`, `thicket.json`, `keep.json`), keeping existing level IDs, names, themes, and `src/levels/worlds.ts` wiring unless the team asks to add/remove a level. (Read `docs/LEVEL_FORMAT.md`; do not edit it.)
- For each map: equal-length rows, `legend` entries for every non-empty tile char, valid `playerStart` (not inside a solid), `objects` at tile coordinates, and the level's `hint`.
- Preserve gameplay-critical placements while translating the skeleton: hub portals aligned with the hub background (`src/config/hub.ts` / `entities/backgrounds/build_hub.py`), each level's captive, boss, coins/gem, moving platforms, hazards (`water`, `thorns`), springs, and enemies. Every level must remain finishable via its boss/exit flow and all levels reachable with `U`.
- Verify traversal: no impossible jumps, soft-locks, spawn-in-wall, or unreachable captive/boss/exit; hazards and pits respawn as expected.
- Run `npm run validate` and `npm run check`; playtest all five levels through Level Select (and portal flow from the Hub).

### 5.2 Updated enemy sprites — mobs and bosses

**Status:** waiting on team sprites.

**Input:** the team provides updated sprite art for mobs and bosses. Confirm sheet/strip format, frame size, frame count, rows, and intended animation fps before wiring.

**Work:**

- Add the provided files under `src/assets/` (`enemy-slime/`, `enemy-rat/`, `enemy-bat/`, `enemy-mimic/`, plus any new boss-specific art assets).
- Update `src/core/creatures.ts` (`CREATURES` entries: `key`, `file`, `frame`, `frames`, `fps`, `body` hitbox) and `ASSET_MANIFEST` in `src/config/assets.ts` if a file needs explicit spritesheet `frame` metadata. Keep placeholder fallbacks so missing art never breaks boot.
- Update `src/entities/bosses/Boss.ts` (`BOSSES`) if bosses get dedicated art keys, scales, hitboxes, animation names, or patterns; keep `son1`–`son3` and `haradhon` IDs, HP/contact balance reviewed with playtest.
- Check `src/core/animations.ts`, `fitBody()`, boss scaling/aura/tints, and boot/preload loading (`import.meta.glob`); ensure every sheet registers all frames and loops correctly.
- Verify missing-asset fallback, `npm run check`, and visual playtest of every mob and boss in its level with no console errors.

### 5.3 Remove stomping

**Work:**

- Remove the stomp branch in `src/scenes/GameScene.ts` (`handleEnemy`): landing on an enemy no longer bounces the hero or damages the enemy. Falling onto an enemy follows normal contact damage (`hurt` + `damagePlayer`), except in judge/invincible mode where enemies pass through harmlessly.
- Remove stomp-only code/settings: `stompBounce` from `src/config/physics.ts` (`TUNING` and `TUNING_META`), and `Player.bounce()` if nothing else uses it (spring bounce stays). Update `strikeEnemy` doc comment (attacks only; no default 1 damage from a stomp).
- Update comments/README wording that describe enemies as stompable (e.g. `Enemy.ts`, README controls table). Do not edit `docs/*.md`.
- Verify `npm run check`; playtest: falling on a mob/boss hurts the hero and leaves the enemy alive; combo attacks still damage/kill; springs still bounce.

### 5.4 Attack responsiveness — playtest tuning

**Status:** pending playtesting; coordinate with §4 combo baseline and §5.2 sprites.

**Goal:** make attacks feel responsive and fair. Adjust attack registration timing, hitboxes, reach/range, and animation timing based on playtest results.

**Suspect areas / levers:**

- `src/content/player.ts`: `PLAYER_SPEC.combo` hitboxes (`reach`, `back`, `height`), `frameRate`, `swing`/`recover` frame counts, and `windowStartMs`/`windowEndMs`.
- `src/entities/Hero.ts` + `src/systems/ComboChain.ts`: currently hits register only when the full swing+recover animation finishes (`hitSteps` at animation end). Consider registering each step's hit on its impact/active frame (or earlier in the clip) while preserving at-most-once per enemy per step, queued attacks, invalid-press cancel, Space reset, and hurt/dodge/death cancel rules.
- Keep attack animation/rooting/facing behavior consistent with §4; preserve `currentAttack`, `attacking`, `lastHitbox` debug API unless intentionally updated.
- Update `tests/unit/combo.test.ts` to mirror any timing/registration changes; add cases for early impact registration/one-hit-per-step if introduced.
- Update README combo timings/rules if they change.
- Playtest all four steps against mobs and bosses; check no double hits, unfair boss hits, or dead inputs; `npm run check` green.

### 5.5 Fix rats

**Status:** blocked on §5.2 and the decision whether to keep the rat enemy.

**Current context:** `Rat` in `src/entities/enemies/Creatures.ts` has HP 2, patrol 70 px/s, detects the hero within `|dx| < 240` and `|dy| < 48`, then charges at 240 px/s for 900 ms; body is small (`34×16` at scale 1.1). `son2` boss uses the rat art at scale 3.4 with the `charge` pattern.

**Work:**

- After new sprites arrive, decide with the team whether rats stay. If **removed**: remove `Rat` from `Creatures.ts`, `enemy.rat` registrations (`src/content/world.ts` / `content/index.ts`), level objects (coordinate with §5.1 maps), `CREATURES.rat` + asset references, and switch/replace `son2`'s boss art/pattern if needed.
- If **kept**: retune so rats are fast/threatening but hittable — reduce charge/patrol speed, add/keep a readable telegraph and charge cooldown, widen the body/hurtbox if art allows, and align hitbox with new sprites. Coordinate with §5.4 attack range/hitbox tuning.
- Playtest in Grove/Thicket/Keep and against `son2`; update tests/README if behavior/data changes; `npm run check` green.

### 5.6 Death counter

**Work:**

- Use the existing `run.deaths` in `src/systems/RunState.ts` as the source of truth (incremented by `die()`, reset by `reset()`); no Save v2 or migration.
- Display it clearly: show a death count in the game HUD (`src/scenes/HudScene.ts`, refreshed via `run:changed` / `run:died`) and show it on the post-death/return feedback or Level Select summary if space allows. Default is the current-run count; confirm if a persistent lifetime count is wanted separately.
- Ensure the counter updates immediately on death and resets correctly on a fresh game.
- Add/update tests (`tests/unit/runState.test.ts` if needed), update README HUD description, and run `npm run check`.

### 5.7 Combo-window sound cue

**Work:**

- Add an audible cue whenever a combo window opens (the transition from closed to open after a step's key press), once per window opening; no spam while the window stays open, and no cue for an ended/cancelled chain.
- Drive it from an explicit edge/event (e.g., `ComboChain` exposes a window-opened signal or `Hero.updateCombo` detects `!wasOpen && inWindow`) and play through `playSfx(scene, 'sfx-combo-window', …)` so it respects mute and stays silent when audio is missing. Add the optional audio load in `src/scenes/BootScene.ts` (and/or a short synthesized WebAudio fallback so the cue works asset-less).
- Keep the visual window hidden per §4 (audio-only cue unless a visual cue is explicitly requested later).
- Test: audio-less boot has no errors, mute works, cue fires once per window and not during invalid/cancelled chains; `npm run check` green; update README audio/controls notes if needed.

---

## 6. Cut list / later ideas

- AI-generated bonus level from Level Select (`askJson` + `validateLevel` + `registerLevel`) — only after dialogue is solid.
- Serverless `/api/llm` proxy for static production builds — optional; local dev gateway is sufficient for judging.
- Any further polish is bug fixes only once the workstreams above are green.
