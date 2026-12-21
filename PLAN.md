# Decodify: The Curse of Haradhon (Execution Plan)

> This file and `PROGRESS.md` are local planning trackers. They are listed in `.gitignore` and must not be committed.
>
> The game is already merged into `dev` (hub, four levels, bosses, shops, combat, art, audio). This plan covers the remaining work agreed after the merge.

---

## 0. Locked decisions

1. **Use `RunState` as-is.** `src/systems/RunState.ts` is the single source of truth for the run: coins, gems, HP, ability levels, `cleared`, `deaths`, judge mode (`allOpen`, `invincible`). Do not add Save v2, migrations, `getHeroStats()`, `Damageable`, or the old four-weapon/skill contracts from the earlier lane plan. All new code reads `run`.
2. **Implement the AI bonus as dialogue only.** No generated-level button in this pass; see §3.
3. **Keep `PLAN.md` and `PROGRESS.md` in `.gitignore`.** They stay local; do not delete them or commit them.
4. **Revamp the hero combo** to the timestamp-driven timings in §4.

Still-standing hackathon constraints:

- The game stays named **Decodify** (title screen, `index.html`, `README.md` heading, `package.json`).
- The `U` unlock-all / judge-mode shortcut on Level Select keeps working.
- `npm run check` must stay green (identity check, secret scan, validate, typecheck, test, build).
- No API keys in `src/`; never commit `.env.local`.
- The game must boot and finish with the AI server/gateway **off**.
- Do not edit `docs/*.md`. Every level and boss stays reachable via Level Select + `U`.
- Audio-less/asset-less fallbacks still boot cleanly.

---

## 1. Git and repository housekeeping

- `.gitignore` includes `/PLAN.md` and `/PROGRESS.md`.
- Keep `PLAN.md` and `PROGRESS.md` updated locally as work proceeds; they are not part of commits.
- No changes to `docs/*.md`.

---

## 2. Run state policy

- `run` from `src/systems/RunState.ts` feeds gameplay, UI, shops, and the AI dialogue context.
- No Save v2 migration, no `getHeroStats()`, no `Damageable` refactor.
- AI prompts must read the live `run` snapshot (coins, gems, deaths, ability levels, cleared levels, HP/max HP).

---

## 3. AI bonus — dynamic dialogue (dialogue only)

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

**Status (2026-12-21):** implemented on `fix/combo_revamp` (unmerged), `npm run check` green. The temporary on-screen combo-window debug HUD has been removed. Remaining: browser playtest of combo feel/hit timing and merge into `dev`.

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

## 5. Cut list / later ideas

- AI-generated bonus level from Level Select (`askJson` + `validateLevel` + `registerLevel`) — only after dialogue is solid.
- Serverless `/api/llm` proxy for static production builds — optional; local dev gateway is sufficient for judging.
- Any further polish is bug fixes only once the two workstreams above are green.
