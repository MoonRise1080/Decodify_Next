# Decodify: The Curse of Haradhon

**Decodify** is a 2D roguelike action platformer built with Phaser 3 and TypeScript for the **Decode December: Online Preliminary Hackathon**. It grows the two-level starter into a full game: a village hub, four portal worlds, a melee combo hero who learns new skills, possessed bosses, caged villagers to rescue, ability shops and a roguelike death rule.

## Story

Haradhon had ten sons. A black curse fell on his family and took seven of them. Demons now wear the bodies of the three sons who are left, and the heart of the curse has taken Haradhon himself.

You set out from his village through four portals. In each world a possessed son holds a villager in a cage. Defeat the son, free the villager, and the village grows stronger. Then face Haradhon in his keep. Only when he follows his ten sons into death can they all rest in peace.

## Quickstart

Install **Node 22.12+ LTS** (`node -v` to check), then:

```bash
npm install
npm run dev
```

Open the printed URL and press **Enter** to start in the village. On Windows PowerShell, use `npm.cmd` if script execution is blocked.

## Controls

### Movement and combat

| Action | Keys |
| :--- | :--- |
| Move | `←` / `→` |
| Jump (hold for higher) | `W`, `↑` or `Z` |
| Quick attack | `Space` |
| Combo 1 | `A` during the 0.2–0.5s window after `Space` |
| Combo 2 | `S` during the 0.5–0.9s window after `A` |
| Combo 3 | `D` during the 0.9–1.5s window after `S` |
| Dash, once Bhola has taught it (see [Skills](#custom-mechanics-and-entities)) | `↓`, `Shift` or `K` |

Each attack plays its animation, and its hit lands once, on the frame where the weapon connects (about 0.16s after `Space` starts, 0.42s for `A`, 0.4s for `S`, 0.75s for `D`; sooner with the Attack speed skill). Combo windows are fixed timelines measured from the key press that started the step, independent of the animation timing. Pressing the expected next key inside its window queues that attack behind the currently playing animation: queued attacks play in order and each lands its own hit. Pressing `A`, `S` or `D` anywhere outside its combo window cancels further chaining for that chain — the last valid combo and any already-queued attacks still play out in full and land their hits. Outside a combo window, a new press of an arrow or jump key cancels the attack and the combo so you can move; a hit that has not landed yet is lost, and the next quick attack waits until the cancelled one would have ended. Keys you were already holding do not cancel. While a combo window is open you can move and jump, but at **75% move speed and 75% jump power** until the swing has ended. `Space` (quick attack) always works and begins a fresh chain: it interrupts `A`, `S` and `D` and clears queued attacks. Pressed during a quick attack, it queues one more quick attack instead of restarting the swing. Taking a hit or dashing breaks the chain, cancels any hit that has not landed yet and clears queued attacks.

### World, menus and audio

| Action | Keys |
| :--- | :--- |
| Enter a portal / talk to a trader or to anyone else in the village / hear the next page | `F` |
| Buy in a shop: a level of its ability for coins / of its skill for gems | `1` / `2` |
| Answer in a talk | `1` / `2` |
| Leave a shop or a talk | `Esc` or `F` |
| Pause / resume | `Esc` or `P` |
| Return to the village (while paused in a level) | `F` |
| Quit to Level Select (while paused) | `Q` |
| Mute / unmute (remembered) | `M` |
| Start a new run (Title) | `Enter` or `Space` |
| Open Level Select (Title) | `L` |

### Judge and developer shortcuts

| Key | Where | Effect |
| :--- | :--- | :--- |
| `U` | Level Select | Unlocks all levels **and turns on judge mode**: every hub portal and shop opens, the hero knows every skill and becomes **invincible**. Press `U` again to toggle invincibility. An `INVINCIBLE` tag shows in the HUD. |
| `~` / `` ` `` | In a level | Open the live physics tuning panel |
| `R` | In a level | Restart the level, with the coins and gems you entered it with |
| `R` (twice) | Title screen | Reset saved progress (be careful) |
| `1`–`9` | Level Select | Quick-start a level card |

To test any world in seconds: **Title → `L` → `U` → pick a card**.

## What we built

### Levels

| # | Level (id) | Setting and mechanic | Enemies | Boss | Caged villager |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Hub | Haradhon's Village (`hub`) | Painted village: campsite, three shops, four portals | none | none | Shopkeepers appear here once rescued, the gem keeper after the first son. The gambler and five others are here from the start, and more people come with every son you beat |
| I | The Drowned Ghat (`ghat`) | River banks in daylight, with a castle on a hill beyond the water; cursed water pits burn on touch; the way leads down from a cliff, over thin platforms and gliding paddles | Slime, Rat | **Youngest Son, the Drowned** (masked swordsman: slashes, and leaps into an overhead cut) | Bhola → Speed stall, and the dash |
| II | The Pale Grove (`grove`) | Orange woods on a pale, windy autumn day, made for running: long flat stretches, springs up to the canopy, spike pits, a gliding paddle | Rat, Slime, Bat | **Middle Son, the Hollow** (wandering swordsman: two swings, then a charge) | Kamini → Damage forge, and faster attacks |
| III | The Black Thicket (`thicket`) | A wood in thick fog: you only see what is close to the hero, and the trunks looming behind it. Paddles over thorn pits, and roads that look right but lead nowhere or back; a wrong turn costs time, never health, and ends at a small trove, but where the road forks, more coins lie on the right one | Bat, Slime, Mimic | **Eldest Son, the Thorned** (hooded sorcerer: floats, dives, and must then stand) | Dadu → Health hut, and longer invulnerability after a hit |
| IV | Haradhon's Keep (`keep`) | The snowy way up to the castle, under a red evening: two spike pits with gliding paddles and a lift, a horde on each step, a long drop, then an empty, silent walk past torches and graves until Haradhon wakes | Slime hordes, Mimic | **Haradhon, Vessel of the Curse** (crowned king: three-swing combos, and his sons' leap and charge; calls their shadows, then strikes from the dark) | none: ending scene |

The two starter levels were replaced by these five.

### Custom mechanics and entities

- **Roguelike run.** Every run starts in the village. Only Portal I is open at first; each cleared world opens the next portal.
- **Death rule.** At 0 HP the hero dies and wakes in the village, between the shops and the portals. **Gems are lost (except those the gem keeper holds) and only 10% of your coins are kept.** Your ability levels, skills, open shops and open portals stay until you start a new run.
- **Keeping what you find.** Restarting a world, or leaving it through the pause menu, gives up the coins and gems you picked up there. Walk out with the freed villager, or through the portal on a return visit, to keep them.
- **Boss → cage → rescue.** Each son keeps a villager in a cage. When the boss falls, the cage opens; touch the villager to free them and finish the world.
- **Return visits.** In a world you already cleared, the son's **shadow** waits: black with red eyes, twice his health, 25% faster, and he drops a gem each time. The fight is optional: a portal at the far end takes you back to the village (`F`). A shadow's health also grows with your damage upgrades, at half the rate.
- **Skills.** Each villager you rescue teaches you a skill for free, and improves it in their shop for gems.

  | Skill | Taught by | At first | Improved for gems |
  | :--- | :--- | :--- | :--- |
  | **Dash**: about 3 tiles straight ahead | Bhola (World I) | every 1.5s | 1.2s (1 gem), 0.9s (2), 0.65s (3) |
  | **Attack speed** | Kamini (World II) | +8% | +16% (2 gems), +24% (4), +32% (6) |
  | **Invulnerability** after a hit (1.2s without it) | Dadu (World III) | 1.5s | 2s (3 gems), 2.5s (6), 3s (9) |

  - The dash protects you from nothing: you cannot get through an enemy, an attack or spikes, and a hit ends it. The hero lights up when he can dash again.
  - Invulnerability only counts against enemies. Spikes, water and thorns hurt again after 1.2s, and he blinks more faintly from then on.
  - If you start at a later world from Level Select, you know what the worlds before it teach.
- **Shops.** A rescued villager reopens their shop in the village, with a trader at the counter.
  - Coins raise its **ability** by a level (8 coins for the first, rising to 60 for the last).
  - Gems improve its **skill**.
  - Each world hides one gem, and every son and every shadow drops one. Now and then a golden bat does, too, and the gambler bets some.
- **The people of the village.** When you come near, they say something by themselves, once per visit. `F` lets them tell more, page by page, in a box over their heads. You stay free to move, and if you walk away they stop.
  - **Five are always there:** a washerwoman at the campsite explains how to move, a guard how to fight, and a storyteller by the fire knows the next boss. The watcher stands beside the newest open portal, tells you what waits behind it, and what she thinks the sons are really doing there. The gravedigger, by the rocks where you wake after a death, counts how often you died and to whom.
  - **Seven come and go,** most of them around the shops. One is there at first, and one more for each son you beat, up to three at a time. Who it is changes every time you come home, and those whose story you have not heard to the end come first. Each knows another part of what happened to Haradhon's family.

    | After | Who may come | Tells |
    | :--- | :--- | :--- |
    | the start | the elder, the dancer | how the family was cursed; the fourth eldest son |
    | the first son | the woodcutter, the bookkeeper | the second youngest son and his axe; why the shops have limits |
    | the second son | the stableboy | the youngest son, who raced horses |
    | the third son | the cook, the idler | the third youngest son, who was never full; why none of this makes sense |

- **The gambler.** He waits before the shops and does not think much of you. Once you have faced a boss he stands by the portals, and once the first son is beaten he makes you an offer (`F`): all your coins, on a shadow or on the next world. He pays when you talk to him, and the HUD shows a running bet.
  - **A shadow:** the Youngest's pays **2 times** the bet, the Middle Son's **3 times**, the Eldest's **4 times**. The first one you beat counts. Come back to the village without a beaten shadow and the bet is **lost**, whether you fought or not. Restarting or leaving once the shadow is awake loses it too.
  - **The next world:** clear it on your very first try, and you get your coins back **and a gem**. Dying, leaving or restarting there loses the bet. He only offers this for a world you have never been in, and not for Haradhon's Keep.
- **The gem keeper.** After the first son he stands before the shops and holds on to your gems, safe from death, until you take them back.
- **Abilities** (up to level 15):
  - Speed: +6% run speed per level, up to +84%.
  - Damage: +30% per level, up to +420%. At the last level a quick attack alone kills a mimic.
  - Health: 5 max HP at first, +2 for the first upgrade and +1 for each one after it, up to 20.
- **Hero.** The fire knight, with a timed attack chain (`Space` quick attack → `A` → `S` → `D`, damage 1/2/3/4), fixed-timeline combo windows independent of animation timing that queue attacks (75% move/jump speed while open), a stun when hit that breaks the chain, and a dash with afterimages once he has learned it.
- **Enemies with health.** Every enemy has HP, flashes and stops for a moment when hit, and drops coins. Only bosses are pushed back.
  - **Slime:** hops over gaps.
  - **Rat:** charges when it sees you.
  - **Bat:** swoops, hangs still for a moment so you can hit back, then returns to its roost.
  - **Golden bat:** swoops through you once and is gone. All bats in the Thicket, where they come out of the fog, and two beside springs in the Grove. Bring one down and it drops 5 coins, or one time in five a gem instead.
  - **Mimic:** looks and moves like a slime until you come close.
- **Bosses.** Haradhon and his sons are human fighters, each with his own moves. A boss stands idle until you come near, each son right in front of his cage. Then he speaks, in a box over his head, and his HP bar appears.
  - **They know how often you died.** The Youngest mocks you for every death so far, the Middle Son and the Eldest for each time their younger brothers killed you. Haradhon quietly counts how often you could have spared his sons, and came back instead. The lines change as the number grows, and when you return to the same boss.
  - **Warning:** before every attack he holds his wind-up under a red mark, and a red glow on the ground shows exactly where the attack will land. An attack that sends ghosts along the ground has a violet ghost mark instead, and violet arrows show where they will run.
  - **Your answer:** step or dash out of the glow, and jump over a charge or a ghost. A boss who charges into a wall is stunned.
  - **Opening:** after each attack he stands still long enough for a combo.
  - **Your hits** stun him for a moment and push him back. That delays his attack. But if your combo catches him while the red area of a swing shows, it breaks the attack:
    - `Space` → `A` cancels the swing and the rest of his combo. After that he leaps, dives or charges before he swings again.
    - `Space` → `A` → `S` stuns him in place for 0.5s.
    - `Space` → `A` → `S` → `D` throws him back. If you press `D` in time, he reels until it lands.
    - At any other time the combo only does its damage. Nothing stops a leap, dive or charge once it has begun, or cancels Haradhon's blows from the dark.
  - **Below half HP** each gets a new move: the Youngest's cut sends a ghost along the ground, the Middle Son charges twice, the Eldest slams his staff for a ghost each way, and Haradhon charges twice.
- **Haradhon's last stand.** His health grows with your damage upgrades, at half the rate. At 75, 50, 25 and 10% of it something new happens, and no blow can skip it.
  - **At 75, 50 and 25%** he rises out of reach, see-through, and calls the shadow of a son: the Youngest, then the Middle Son, then the Eldest, each as strong as the first time you met, with a little more health if you bought damage. Meanwhile his own HP bar waits at the top of the screen. Beat it and Haradhon comes back down, open for a moment. After the second shadow he puts out the light at once and strikes from the dark, once, and from then on he also calls bats.
  - **After the third shadow** he puts out the light again from time to time.
  - **In the dark** you only see a small circle around the hero, and Haradhon is gone until his mark shows where he will strike. It is quick and there is no glow: get away from him at once. Then the light returns.
  - **At 10%** he strikes from the dark three times in a row.
- **New hazards.** Two new tile kinds, `water` and `thorns`. Hazards and pits cost 1 HP and put you back on the last safe ground.
- **HUD.** Your health as a golden bar with a line between the hearts, how often you died, coins, gems, ability levels, the boss bar, and messages at the top of the screen so they never cover the hero. What bosses, freed villagers and the people of the village say stands over their own heads.
- **Audio.** Village, boss and final-boss music; sound effects for attacks, jumps, coins, portals and menus; mute with `M`.

### Code map (new and changed)

| Area | Files |
| :--- | :--- |
| Run state, abilities, skills, death rule, judge mode | `src/systems/RunState.ts`, `src/config/run.ts` (numbers and prices) |
| Return visits to cleared levels | `src/systems/Revisit.ts` |
| Hero, combo and dash | `src/entities/Hero.ts`, `src/content/player.ts`, `src/systems/ComboChain.ts` |
| Enemies | `src/entities/Enemy.ts`, `src/entities/enemies/Creatures.ts` |
| Bosses | `src/content/bosses.ts` (art, numbers, moves), `src/systems/BossBrain.ts` (timing), `src/systems/BossPhases.ts` (the parts of Haradhon's fight), `src/systems/BossLines.ts` (what they say about your deaths), `src/entities/bosses/` (movement, hits, hit zones, shockwaves), `src/systems/Arena.ts` |
| Villagers, gems, portals | `src/entities/Captive.ts`, `src/entities/Gem.ts`, `src/entities/Portal.ts` |
| What people say, over their heads | `src/ui/SpeechBox.ts` |
| Hub shops and shop screen | `src/systems/HubShops.ts`, `src/scenes/ShopScene.ts` |
| People of the village | `src/systems/Villagers.ts` (who is there, where, and what they say and take), `src/systems/HubPeople.ts`, `src/scenes/TalkScene.ts` (gambler and gem keeper), the bet itself in `src/systems/RunState.ts` |
| Fog and darkness | `src/systems/Fog.ts` and `src/systems/mist.ts` (the Thicket: how it looks, and how thick it is where), `src/systems/Darkness.ts` (Haradhon) |
| Audio, sprite strips | `src/core/audio.ts`, `src/core/creatures.ts` |
| Levels | `src/levels/{hub,ghat,grove,thicket,keep}/*.json` |
| Story text | `src/content/story.ts` |
| Ending | `src/scenes/EndingScene.ts` |
| Tests | `tests/unit/runState.test.ts` (run, shops, skills, death rule, judge mode), `tests/unit/combo.test.ts` (attack timing), `tests/unit/villagers.test.ts` (who is in the village and what they tell, bets, gem keeper), `tests/unit/bossBrain.test.ts`, `tests/unit/bossPhases.test.ts`, `tests/unit/bossLines.test.ts` and `tests/unit/bosses.test.ts` (boss moves, phases, lines and art), `tests/unit/mist.test.ts` (fog), `tests/e2e/smoke.spec.ts` |

## AI features and offline behaviour

This build ships **no runtime AI feature**. The game never makes a network request, so it boots, plays and finishes the same way with or without an AI gateway. The optional client in `src/ai/client.ts` is still in place but unused, and there are no API keys in `src/`.

## Asset credits

| Asset | Source | Licence |
| :--- | :--- | :--- |
| Hero: fire knight | *Elementals: Fire Knight* (free version 1.1), itch.io | Free pack licence; repacked into one sheet |
| Enemies: Slime, Rat, Bat, Mimic | *Monsters Creatures Fantasy 2*, itch.io | Free pack licence |
| Bosses: Youngest, Middle and Eldest Son, Haradhon | *Martial Hero 2*, *Martial Hero 3*, *Evil Wizard 2*, *Medieval King Pack 2*; repacked into one sheet each. The shockwave spirit is cut from *Evil Wizard 2*, and the shadows are recoloured from the same sheets | CC0 (licence file in each pack) |
| Caged villagers (Homeless 1–3) and traders (Trader 1–3) | [Craftpix.net](https://craftpix.net) | [Craftpix file licence](https://craftpix.net/file-licenses/) |
| Village hub art, the ground and moving platforms of the levels, the backgrounds of the levels and the title, the Ghat's water, the Thicket's fog, the Grove's leaves, and the Keep's torches, statues and graves | [GandalfHardcore](https://gandalfhardcore.itch.io/) pixel-art packs, composed into one hub image. The ground tiles, the platforms, the layers of the backgrounds, the fog, the leaves and the statues are cut or put together from pieces of the same packs | Use in games allowed; redistributing the raw files is not, so only the composed and cut images ship |
| The hero's health bar | The yellow bar of the *Hp bar* pack by [GandalfHardcore](https://gandalfhardcore.itch.io/), made longer | Same as above |
| The people of the village, except the traders | *Character Asset Pack* by [GandalfHardcore](https://gandalfhardcore.itch.io/), put together from its bodies, clothes and hair, some of them recoloured | Same as above |
| Music and sound effects (`public/audio/`) | Added by the team | Source and licence to be confirmed |
| Coins, gem, other hazards | Drawn in code at runtime | Part of this project |

## Hackathon rules and judging

- The game stays named **Decodify** on the title screen, browser tab (`index.html`), this README heading and `package.json`.
- `U` on Level Select unlocks every level (`SaveManager.unlockAll`) and is kept working.
- No API keys in `src/`; `.env.local` and `node_modules` are not committed.
- Deliverables: this repository, a passing `npm run check`, this README, and a 2 to 5 minute demo video.

| Criterion | Weight |
| :--- | :---: |
| Gameplay and Fun | 30% |
| Technical Execution | 25% |
| Creativity and Identity | 25% |
| Craft and Polish | 20% |
| AI Integration (optional bonus) | up to +15% |

## Scripts

Run `npm run check` before submitting. It checks the Decodify name, scans `src/` for API keys, and runs `validate`, `typecheck`, `test` and `build`.

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Start the Vite dev server with hot reload |
| `npm run check` | Full submission gate |
| `npm run build` | Type-check and build static files into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright smoke tests (`npx playwright install chromium` once) |
| `npm run validate` | Validate every level JSON |

`vite.config.ts` sets `base: './'`, so `dist/` can be deployed to Vercel, Netlify or GitHub Pages.

## Further docs

The starter guides are in `docs/`: [CHALLENGES.md](docs/CHALLENGES.md), [EXTENDING.md](docs/EXTENDING.md), [LEVEL_FORMAT.md](docs/LEVEL_FORMAT.md), [TUNING.md](docs/TUNING.md), [ASSETS.md](docs/ASSETS.md), [CHARACTERS.md](docs/CHARACTERS.md), [AI.md](docs/AI.md) and the [problem statement](docs/Decodify_Problem_Statement.pdf).
