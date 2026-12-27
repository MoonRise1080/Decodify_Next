import { expect, test, type Page } from '@playwright/test';
import { HUB } from '@/config/hub';
import { STORY } from '@/content/story';
import { bossLine } from '@/systems/BossLines';

/**
 * End-to-end smoke tests.
 *
 * They prove the built game boots into the Hub, survives input, that beating a
 * boss and rescuing the villager returns to the Hub with the next portal open, that
 * his shadow waits in the cleared level and gives a gem,
 * that the U judge shortcut unlocks every level, that every boss waits, warns, hits
 * and can be beaten, that the hero's combo interrupts an attack but not an opening, that the sons mock the hero for his deaths, that Haradhon calls
 * his sons and strikes from the dark first, that a bat pauses after its swoop, or
 * is gone in the Thicket, that the fog there is thin around the hero, that a restart gives up what was
 * picked up, that the health bar stays empty until the hero wakes in the village, that the gambler
 * pays both kinds of bet and keeps a lost one, that gems are safe with their keeper, that a villager
 * tells his story over his head, that another teaches a skill and improves it for a gem, that the
 * hero cannot dash through an enemy or spikes, and that nobody gets through spikes heart by heart —
 * all without a runtime error.
 *
 *   npx playwright install chromium
 *   npm run test:e2e
 */

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return (game?.scene.getScenes(true) ?? []).map((scene: any) => scene.scene.key as string);
  });
}

async function bootToTitle(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: { isBooted?: boolean } }).__DECODIFY__;
    return Boolean(game?.isBooted);
  });
  await page.waitForTimeout(700);
  await expect.poll(() => activeScenes(page)).toContain('Title');
}

async function levelId(page: Page): Promise<string | undefined> {
  return page.evaluate(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game')?.levelDef?.id,
  );
}

/** The coins and gems on the HUD: the run itself is out of reach of the page. */
async function money(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const hud = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Hud');
    return [Number(hud.coinsText.text), Number(hud.gemsText.text)];
  });
}

/** Wait until the hero is in a level. The mark tells a new visit from the one before. */
async function arrive(page: Page, id: string): Promise<void> {
  await page.waitForFunction((id) => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    return scene.scene.isActive() && scene.levelDef.id === id && !scene.player.seen;
  }, id);
  await page.evaluate(() => {
    (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game').player.seen = true;
  });
}

async function enter(page: Page, id: string): Promise<void> {
  await page.evaluate(
    (levelId) =>
      (window as { __DECODIFY__?: any }).__DECODIFY__.scene
        .getScene('Game')
        .scene.start('Game', { levelId }),
    id,
  );
  await arrive(page, id);
}

/** Pick up the hidden gem of a stage and ten of the coins that lie there. */
async function collect(page: Page): Promise<void> {
  await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const items = [...scene.groups.coins.getChildren()];
    const coins = items.filter((item: any) => !item.isGem).slice(0, 10);
    for (const item of [...coins, items.find((item: any) => item.isGem)]) scene.handleCoin(item);
  });
}

test('boots into the Hub and survives movement and attack input', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await expect.poll(() => levelId(page)).toBe('hub');

  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(350);
  await page.keyboard.press('KeyW');
  await page.waitForTimeout(350);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Space');
  await page.keyboard.press('Shift');
  await page.waitForTimeout(400);

  expect(errors, errors.join('\n')).toEqual([]);
});

test('beating the Ghat boss opens the next portal and leaves his shadow behind', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await expect.poll(() => levelId(page)).toBe('hub');

  await page.evaluate(() =>
    (window as { __DECODIFY__?: any }).__DECODIFY__.scene
      .getScene('Game')
      .scene.start('Game', { levelId: 'ghat' }),
  );
  await expect.poll(() => levelId(page)).toBe('ghat');

  // Defeat the boss through the same path the hero's combo uses, with the hero high in the air
  // by a wall: the gem must not land out of reach, in the wall or behind it, nor over the river.
  const gem = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const { player, level, groups } = scene;
    const boss = groups.enemies.getChildren().find((enemy: any) => enemy.maxHp);
    const tile = level.tileSize;
    const top = (col: number) => {
      let row = 0;
      while (row < level.heightTiles && !level.isSolidAt((col + 0.5) * tile, (row + 0.5) * tile))
        row++;
      return row;
    };
    // The first ground with a wall of two tiles or more to its right.
    let col = 1;
    while (col < level.widthTiles && !(top(col) < level.heightTiles && top(col) - top(col + 1) > 1))
      col++;
    const wall = (col + 1) * tile;
    // Measured before he is moved: his body only follows in the next frame.
    const feet = player.body.bottom - player.y;
    const ground = top(col) * tile - feet;
    scene.safe = { x: wall - 40, y: ground };
    player.body.reset(wall - 16, ground - 100);
    boss.hit(boss.hp, player.x);
    const gem = groups.coins.getChildren().at(-1);

    // The same at the end of the boss's ground, where the river begins.
    const { right, floor } = boss.arena;
    scene.safe = { x: right - 40, y: floor - feet - 1 };
    player.body.reset(right - 16, scene.safe.y);
    scene.dropGem();
    const fromRiver = right - groups.coins.getChildren().at(-1).x;
    return {
      isGem: gem.isGem,
      fromWall: wall - gem.x,
      up: Math.round((ground - gem.y) / 10),
      fromRiver,
    };
  });
  expect(gem).toEqual({ isGem: true, fromWall: 76, up: 4, fromRiver: 76 });
  await page.waitForTimeout(600);

  // Walk into the freed villager.
  await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const captive = scene.captives[0];
    // Above the ground: with his feet in it he would sink.
    scene.player.body.reset(captive.trigger.x, captive.trigger.y - 20);
  });

  // About 4 s of play, but twice that with all tests running at once.
  await expect.poll(() => levelId(page), { timeout: 15000 }).toBe('hub');
  const portals = await page.evaluate(() =>
    (window as { __DECODIFY__?: any }).__DECODIFY__.scene
      .getScene('Game')
      .groups.portals.getChildren()
      .map((portal: any) => portal.options.locked),
  );
  expect(portals).toEqual([false, false, true, true]);

  // Back in the cleared level: no captive, but the stronger shadow of the boss.
  await page.evaluate(() =>
    (window as { __DECODIFY__?: any }).__DECODIFY__.scene
      .getScene('Game')
      .scene.start('Game', { levelId: 'ghat' }),
  );
  await expect.poll(() => levelId(page)).toBe('ghat');
  const shadow = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const boss = scene.groups.enemies.getChildren().find((enemy: any) => enemy.maxHp);
    const { key } = boss.texture;
    const before = { key, health: boss.maxHp / boss.def.hp, captives: scene.captives.length };
    const { player } = scene;
    player.body.reset(boss.x - 60, boss.arena.floor - (player.body.bottom - player.y) - 1);
    (window as { boss?: any }).boss = boss;
    return before;
  });
  expect(shadow).toEqual({ key: 'boss-son1-shadow', health: 2, captives: 0 });
  await page.waitForFunction(() => (window as { boss?: any }).boss.lastHitbox);
  const drop = await page.evaluate(() => {
    const { boss } = window as { boss?: any };
    const { coins } = boss.scene.groups;
    const gems = () => coins.getChildren().filter((coin: any) => coin.isGem).length;
    const before = gems();
    boss.hit(boss.hp, boss.x);
    return [before, gems()];
  });
  expect(drop).toEqual([0, 1]);
  await page.waitForFunction(() => !(window as { boss?: any }).boss.active);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('restarting or leaving by the menu gives up what was picked up, and death stays final', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await expect.poll(() => levelId(page)).toBe('hub');

  await arrive(page, 'hub');
  await enter(page, 'ghat');
  await collect(page);
  expect(await money(page)).toEqual([10, 1]);
  await page.keyboard.press('KeyR');
  await arrive(page, 'ghat');
  expect(await money(page)).toEqual([0, 0]);

  // Out by the pause menu, F.
  await collect(page);
  expect(await money(page)).toEqual([10, 1]);
  await page.keyboard.press('Escape');
  await expect.poll(() => activeScenes(page)).toContain('Pause');
  await page.keyboard.press('KeyF');
  await arrive(page, 'hub');
  expect(await money(page)).toEqual([0, 0]);

  // While he dies, neither R nor the pause button of the HUD gets him out of it.
  await enter(page, 'ghat');
  await collect(page);
  await page.evaluate(() =>
    (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game').damagePlayer(99),
  );
  expect(await money(page)).toEqual([1, 0]);
  await page.keyboard.press('KeyR');
  await page.evaluate(() => {
    const hud = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Hud');
    hud.children.list.find((item: any) => item.text === '❚❚').emit('pointerdown');
  });
  await page.waitForTimeout(300);
  expect(await levelId(page)).toBe('ghat');
  expect(await activeScenes(page)).not.toContain('Pause');
  await arrive(page, 'hub');
  expect(await money(page)).toEqual([1, 0]);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('the health bar empties, stays empty while he dies, and is full in the village', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await arrive(page, 'hub');
  await enter(page, 'ghat');
  const hud = () =>
    page.evaluate(() => {
      const { health, deathsText } = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene(
        'Hud',
      );
      return [health.label.text, health.fill.visible, deathsText.text];
    });
  const hurt = (hearts: number) =>
    page.evaluate(
      (hearts) =>
        (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game').damagePlayer(hearts),
      hearts,
    );
  expect(await hud()).toEqual(['5/5', true, 'Deaths 0']);
  await hurt(2);
  expect(await hud()).toEqual(['3/5', true, 'Deaths 0']);
  await hurt(3);
  await page.waitForTimeout(300);
  expect(await levelId(page)).toBe('ghat');
  expect(await hud()).toEqual(['0/5', false, 'Deaths 1']);
  await arrive(page, 'hub');
  await expect.poll(hud).toEqual(['5/5', true, 'Deaths 1']);
  expect(errors, errors.join('\n')).toEqual([]);
});

test.describe('the village', () => {
  test.describe.configure({ mode: 'parallel' });

  const { gambler } = STORY.people;

  /** A fresh run, and home again from the first son with ten coins and a gem. */
  async function beatFirstSon(page: Page): Promise<void> {
    await enter(page, 'ghat');
    await collect(page);
    await strike(page, 0.001); // he wakes
    await complete(page);
    expect(await money(page)).toEqual([10, 1]);
  }

  /** The villager of the stage is freed, and the hero is home. */
  async function complete(page: Page): Promise<void> {
    await page.evaluate(() =>
      (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game').completeLevel(),
    );
    await arrive(page, 'hub');
  }

  /** Hit the boss of the stage, or his shadow. Without `damage`, he falls. */
  async function strike(page: Page, damage?: number): Promise<void> {
    await page.evaluate((damage) => {
      const { groups } = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      const boss = groups.enemies.getChildren().find((enemy: any) => enemy.maxHp);
      boss.hit(damage ?? boss.hp, boss.x);
    }, damage);
  }

  /** Put the hero beside someone. */
  async function approach(page: Page, id: string): Promise<void> {
    await page.evaluate((id) => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      const { sprite } = scene.hubPeople.people.find((person: any) => person.id === id);
      scene.player.body.reset(sprite.x - 20, scene.player.y);
    }, id);
  }

  /** Talk to someone, give an answer, and leave. Returns what he said at first. */
  async function talk(page: Page, id: string, key: string): Promise<string> {
    await approach(page, id);
    await page.waitForTimeout(100);
    await page.keyboard.press('KeyF');
    await expect.poll(() => activeScenes(page)).toContain('Talk');
    const said = await page.evaluate(
      () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Talk').says.text,
    );
    await page.keyboard.press(key);
    await page.waitForTimeout(100);
    await page.keyboard.press('KeyF');
    await expect.poll(() => activeScenes(page)).not.toContain('Talk');
    return said;
  }

  /** Wait until the message at the top says this. */
  const told = (page: Page, news: string) =>
    page.waitForFunction(
      (news) =>
        (window as { __DECODIFY__?: any }).__DECODIFY__.scene
          .getScene('Hud')
          .toast.text.includes(news),
      news,
    );

  /** What is in the box over someone's head, if he is the one who speaks. */
  const words = (page: Page, id: string) =>
    page.evaluate((id) => {
      const { hubPeople } = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      return hubPeople?.speaker?.id === id ? hubPeople.words.text : undefined;
    }, id);

  test.beforeEach(async ({ page }) => {
    await bootToTitle(page);
    await page.keyboard.press('Enter');
    await arrive(page, 'hub');
  });

  test('the gambler takes a bet, and pays when the shadow falls', async ({ page }) => {
    const errors = collectErrors(page);
    await approach(page, 'gambler');
    await expect.poll(() => words(page, 'gambler')).toBe(gambler.newcomer);

    await beatFirstSon(page);
    expect(await talk(page, 'gambler', 'Digit1')).toContain('You finally did it');
    expect(await money(page)).toEqual([0, 1]);

    await enter(page, 'ghat');
    await strike(page);
    await enter(page, 'hub');
    // He pays before the hero answers, and 3 is no answer.
    expect(await talk(page, 'gambler', 'Digit3')).toContain('As promised');
    expect(await money(page)).toEqual([20, 1]);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('the gambler pays a gem for the next stage, if it is cleared on the first try', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await beatFirstSon(page);
    await talk(page, 'gambler', 'Digit2');
    expect(await money(page)).toEqual([0, 1]);
    await enter(page, 'grove');
    await complete(page);
    await told(page, gambler.owesGem);

    // He pays, and takes the coins again, for the stage after that.
    expect(await talk(page, 'gambler', 'Digit2')).toContain('a deal is a deal');
    expect(await money(page)).toEqual([0, 2]);
    await enter(page, 'thicket');
    await page.keyboard.press('KeyR');
    await arrive(page, 'thicket');
    await told(page, gambler.keeps(10));
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('a villager speaks by himself, and tells his story page by page', async ({ page }) => {
    const errors = collectErrors(page);
    const { watcher, storyteller } = STORY.people;
    await approach(page, 'watcher');
    await expect.poll(() => words(page, 'watcher')).toBe(watcher.says.ghat);
    for (const text of watcher.tells.ghat) {
      await page.keyboard.press('KeyF');
      await expect.poll(() => words(page, 'watcher')).toBe(text);
    }
    // The box is over his head, and the village goes on around them.
    const place = await page.evaluate(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      const { speaker, words } = scene.hubPeople;
      const { sprite } = speaker;
      return { aside: words.x - sprite.x, over: sprite.getBounds().top - words.y };
    });
    expect(place.aside).toBe(0);
    expect(place.over).toBeGreaterThan(0);
    expect(await activeScenes(page)).toEqual(['Game', 'Hud']);
    await page.keyboard.press('KeyF');
    await expect.poll(() => words(page, 'watcher')).toBeUndefined();

    // Who walks away in the middle of it hears no more.
    await approach(page, 'storyteller');
    await page.waitForTimeout(100);
    await page.keyboard.press('KeyF');
    await expect.poll(() => words(page, 'storyteller')).toBe(storyteller.tells.ghat[0]);
    await approach(page, 'fencer');
    await expect.poll(() => words(page, 'storyteller')).toBeUndefined();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('Bhola teaches the dash, and a gem shortens the wait for the next one', async ({ page }) => {
    const errors = collectErrors(page);
    /** Down. Returns how long he has to wait then, ms, or 0 if he does not dash. */
    const dash = () =>
      page.evaluate(async () => {
        const { player } = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
        for (const type of ['keydown', 'keyup']) {
          window.dispatchEvent(new KeyboardEvent(type, { code: 'ArrowDown', cancelable: true }));
        }
        const { scene } = player;
        await new Promise((next) => scene.events.once('postupdate', next));
        return player.dashing ? Math.round(player.dashReadyAt - scene.time.now) : 0;
      });
    expect(await dash()).toBe(0);
    await beatFirstSon(page);
    await told(page, STORY.skills.dash.learned);
    expect(await dash()).toBe(1500);

    await page.evaluate((x) => {
      const { player } = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      player.body.reset(x, player.y);
    }, HUB.shops.speed.x);
    await page.waitForTimeout(100);
    await page.keyboard.press('KeyF');
    await expect.poll(() => activeScenes(page)).toContain('Shop');
    await page.keyboard.press('Digit2');
    await page.waitForTimeout(100);
    await page.keyboard.press('KeyF');
    await expect.poll(() => activeScenes(page)).not.toContain('Shop');
    expect(await money(page)).toEqual([10, 0]);

    await page.waitForFunction(
      () =>
        !(window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game').player.dashReadyAt,
    );
    expect(await dash()).toBe(1200);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('a death loses the bet, but not the gems with their keeper', async ({ page }) => {
    const errors = collectErrors(page);
    await beatFirstSon(page);
    await talk(page, 'gemKeeper', 'Digit1');
    await talk(page, 'gambler', 'Digit1');
    expect(await money(page)).toEqual([0, 0]);

    await enter(page, 'ghat');
    await page.evaluate(() =>
      (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game').damagePlayer(99),
    );
    await arrive(page, 'hub');
    // He wakes between the two, and only one speaks at a time.
    const { gravedigger } = STORY.people;
    await expect.poll(() => words(page, 'gravedigger')).toBe(gravedigger.says[1].lines[0]);
    await told(page, gambler.keeps(10));
    await approach(page, 'gambler');
    await expect.poll(() => words(page, 'gambler')).toBe(gambler.doubt);
    await talk(page, 'gemKeeper', 'Digit2');
    expect(await money(page)).toEqual([0, 1]);
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test('U on Level Select unlocks every level', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.keyboard.press('KeyL');
  await expect.poll(() => activeScenes(page)).toContain('LevelSelect');
  await page.keyboard.press('KeyU');
  await page.waitForTimeout(300);

  const unlocked = await page.evaluate(
    () => JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null')?.unlocked ?? [],
  );
  expect(unlocked).toEqual(expect.arrayContaining(['hub', 'ghat', 'grove', 'thicket', 'keep']));
  expect(errors, errors.join('\n')).toEqual([]);
});

/** Start a fresh run and go straight to a level. */
async function enterLevel(page: Page, level: string): Promise<void> {
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await expect.poll(() => levelId(page)).toBe('hub');
  await goTo(page, level);
}

/** Go straight to another level, and wait until it and its HUD have started. */
async function goTo(page: Page, level: string): Promise<void> {
  await page.evaluate(
    (levelId) =>
      (window as { __DECODIFY__?: any }).__DECODIFY__.scene
        .getScene('Game')
        .scene.start('Game', { levelId }),
    level,
  );
  await page.waitForFunction((level) => {
    const { scene } = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return scene.getScene('Hud').levelId === level && scene.isActive('Hud');
  }, level);
}

test.describe('bosses, bats and spikes', () => {
  test.describe.configure({ mode: 'parallel' });

  for (const [level, boss] of [
    ['ghat', 'Youngest Son'],
    ['grove', 'Middle Son'],
    ['thicket', 'Eldest Son'],
    ['keep', 'Haradhon'],
  ] as const) {
    test(`${boss} waits, warns, hits the hero and stays in his arena`, async ({ page }) => {
      const errors = collectErrors(page);
      await enterLevel(page, level);

      // He stands idle, in front of the cage if there is one, while the hero is far away.
      await page.waitForTimeout(500);
      const waiting = await page.evaluate(() => {
        const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
        const boss = scene.groups.enemies.getChildren().find((enemy: any) => enemy.maxHp);
        const cage = scene.captives[0];
        return {
          awake: boss.awake,
          anim: boss.anims.getName(),
          nearCage: !cage || (boss.x < cage.x && cage.x - boss.x < 130),
        };
      });
      expect(waiting).toEqual({
        awake: false,
        anim: expect.stringMatching(/-idle$/),
        nearCage: true,
      });

      // Alone with the boss, within reach of his weapon.
      await page.evaluate(() => {
        const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
        const enemies = [...scene.groups.enemies.getChildren()];
        const boss = enemies.find((enemy: any) => enemy.maxHp);
        for (const enemy of enemies) if (enemy !== boss) enemy.destroy();
        const { body } = scene.player;
        body.reset(boss.x - 70, boss.arena.floor - (body.bottom - scene.player.y) - 1);
        (window as { boss?: any }).boss = boss;
      });
      await page.waitForFunction(() => (window as { boss?: any }).boss.mark.visible);

      // A hit stuns him, but his warning and its hit zone stay, and the attack still comes.
      const hit = await page.evaluate(() => {
        const { boss, __DECODIFY__ } = window as { boss?: any; __DECODIFY__?: any };
        boss.hit(1, __DECODIFY__.scene.getScene('Game').player.x);
        const zone = boss.zone.commandBuffer.length > 0;
        return { stunned: boss.brain.stunned, warns: boss.mark.visible, zone };
      });
      expect(hit).toEqual({ stunned: true, warns: true, zone: true });
      await page.waitForFunction(() => {
        const { boss, __DECODIFY__ } = window as { boss?: any; __DECODIFY__?: any };
        const { player, time } = __DECODIFY__.scene.getScene('Game');
        return boss.lastHitbox && player.isInvulnerable(time.now);
      });

      const place = await page.evaluate(() => {
        const { body, arena, hp, maxHp } = (window as { boss?: any }).boss;
        const inside = body.left >= arena.left - 2 && body.right <= arena.right + 2;
        return { inside, aboveGround: body.bottom <= arena.floor + 2, lost: maxHp - hp };
      });
      expect(place).toEqual({ inside: true, aboveGround: true, lost: 1 });

      // One blow ends a son: he falls, fades and is gone. Haradhon has a test of his own.
      if (level !== 'keep') {
        await page.evaluate(() => {
          const { boss } = window as { boss?: any };
          boss.hit(boss.hp, boss.x);
        });
        await page.waitForFunction(() => !(window as { boss?: any }).boss.active);
      }
      expect(errors, errors.join('\n')).toEqual([]);
    });
  }

  /** Space, A, S, D against the Youngest, during his warning or in his opening. */
  async function comboAgainstBoss(page: Page, when: 'warning' | 'opening') {
    await enterLevel(page, 'ghat');
    await page.evaluate((opening) => {
      const w = window as { __DECODIFY__?: any; boss?: any; blows?: any[] };
      const scene = w.__DECODIFY__.scene.getScene('Game');
      const enemies = [...scene.groups.enemies.getChildren()];
      const boss = enemies.find((enemy: any) => enemy.maxHp);
      for (const enemy of enemies) if (enemy !== boss) enemy.destroy();
      const { body } = scene.player;
      body.reset(boss.x - 60, boss.arena.floor - (body.bottom - scene.player.y) - 1);

      if (opening) {
        boss.wake();
        boss.brain.interrupt([{ do: 'rest', ms: 60_000 }]);
      }

      const press = (code: string, keyCode: number) => {
        for (const type of ['keydown', 'keyup']) {
          const event = new KeyboardEvent(type, { code, bubbles: true, cancelable: true });
          Object.defineProperty(event, 'keyCode', { get: () => keyCode });
          window.dispatchEvent(event);
        }
      };
      // Each key in its window, by the clock of the game, so a slow computer cannot miss one.
      const keys: [string, number][] = [
        ['Space', 32],
        ['KeyA', 65],
        ['KeyS', 83],
        ['KeyD', 68],
      ];
      const blows: any[] = (w.blows = []);
      const { comboChain } = scene.player;
      let pressed = 0;
      let { hp } = boss;
      let { x } = boss.body.center;
      scene.events.on('update', () => {
        const start = opening ? boss.brain.step?.do === 'rest' : boss.mark.visible;
        const ready = pressed === 0 ? start : comboChain.inWindow;
        if (pressed < 4 && comboChain.step === pressed - 1 && ready) press(...keys[pressed++]!);
        if (boss.hp < hp) {
          const { stunLeft, swinging } = boss.brain;
          // `from` is where the blow met him. Since then he has moved, on a slow computer farther.
          blows.push({
            stun: stunLeft,
            swinging,
            mark: boss.mark.visible,
            from: x,
            x: boss.body.center.x,
          });
        }
        hp = boss.hp;
        x = boss.body.center.x;
      });
      w.boss = boss;
    }, when === 'opening');

    await page.waitForFunction(() => (window as { blows?: any[] }).blows?.length === 4);
    await page.waitForFunction(() => !(window as { boss?: any }).boss.brain.stunned);
    return page.evaluate(() => {
      const { boss, blows } = window as { boss?: any; blows?: any[] };
      return { blows: blows!, x: boss.body.center.x, swung: Boolean(boss.lastHitbox) };
    });
  }

  test('Space, A cancels a swing, S stuns the boss in place and D throws him back', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    const { blows, x, swung } = await comboAgainstBoss(page, 'warning');
    const [space, a, s, d] = blows;
    expect(space).toMatchObject({ swinging: true, mark: true });
    expect(a).toMatchObject({ swinging: false, mark: false });
    expect(s.stun).toBeGreaterThan(400);
    expect(s.stun).toBeLessThanOrEqual(500);
    expect(Math.abs(d.from - s.x)).toBeLessThan(15); // he stays in place until D lands
    expect(x - s.x).toBeGreaterThan(100);
    expect(swung).toBe(false);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('the same combo in his opening only hits him', async ({ page }) => {
    const errors = collectErrors(page);
    const { blows, x } = await comboAgainstBoss(page, 'opening');
    for (const { stun } of blows) expect(stun).toBeLessThanOrEqual(250);
    expect(x - blows[2].x).toBeLessThan(50); // the small push of S and of D
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('the sons mock the hero for his deaths when he comes back', async ({ page }) => {
    const errors = collectErrors(page);
    /** Wake the boss of the level, and read what he says over his head. */
    const wake = () =>
      page.evaluate(() => {
        const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
        const boss = scene.groups.enemies.getChildren().find((enemy: any) => enemy.maxHp);
        boss.hit(1, 0);
        return boss.words.text;
      });
    const deathsTo = { son1: 0, son2: 0, son3: 0, haradhon: 0 };

    await enterLevel(page, 'ghat');
    const first = bossLine('son1', { deaths: 0, deathsTo });
    expect(await wake()).toBe(first);

    // The hero dies in that fight, wakes up in the village and returns.
    await page.evaluate(() =>
      (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game').damagePlayer(99),
    );
    await expect.poll(() => levelId(page), { timeout: 10_000 }).toBe('hub');
    // Between the last shop and the first portal, not at the campsite.
    const wokeAt = await page.evaluate(
      () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game').player.x,
    );
    expect(wokeAt).toBeGreaterThan(HUB.shops.health.x + HUB.shops.health.halfWidth);
    expect(wokeAt).toBeLessThan(HUB.portals[0] - 56); // half an arch
    const once = { deaths: 1, deathsTo: { ...deathsTo, son1: 1 } };
    await goTo(page, 'ghat');
    expect(bossLine('son1', once)).not.toBe(first);
    expect(await wake()).toBe(bossLine('son1', once));
    await goTo(page, 'grove');
    expect(await wake()).toBe(bossLine('son2', once));
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('Haradhon calls his sons in order and strikes from the dark before he falls', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors = collectErrors(page);
    await enterLevel(page, 'keep');

    // The hero stands still and cannot die, and each blow is far stronger than any real one.
    await page.evaluate(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      const enemies = [...scene.groups.enemies.getChildren()];
      const boss = enemies.find((enemy: any) => enemy.maxHp);
      for (const enemy of enemies) if (enemy !== boss) enemy.destroy();
      const { player } = scene;
      const floor = boss.arena.floor;
      player.body.reset(boss.x - 250, floor - (player.body.bottom - player.y) - 1);

      const hud = scene.scene.get('Hud');
      const bars = () =>
        [hud.waitingBar, hud.bossBar].map(({ box, name }: any) => (box.visible ? name.text : ''));
      const fight = {
        marks: [],
        sons: [],
        bars: [],
        lowest: 999,
        strikes: 0,
        hurt: 0,
        lit: true,
      };
      Object.assign(window, { boss, fight });
      scene.damagePlayer = () => fight.hurt++;
      let step: any;
      let called: any;
      scene.events.on('update', () => {
        const { brain, phases, son } = boss;
        const marks = fight.marks as number[];
        const sons = fight.sons as unknown[];
        const shown = fight.bars as unknown[];
        if (phases.begun > marks.length) marks.push(+(boss.hp / boss.maxHp).toFixed(2));
        if (son !== called) sons.push([son.id, son.maxHp]);
        called = son;
        if (brain.step !== step && ['call', 'rest'].includes(brain.step?.do)) shown.push(bars());
        if (brain.step?.do === 'watch') {
          fight.lowest = Math.min(fight.lowest, floor - boss.body.bottom);
        }
        if (brain.step !== step && brain.step?.do === 'strike' && boss.dark) fight.strikes++;
        step = brain.step;
        fight.lit = !boss.darkness?.shade.visible;
        const target = son?.alive ? son : boss;
        if (target.alive && !boss.dark) target.hit(1000, player.x);
      });
    });
    await page.waitForFunction(() => !(window as { boss?: any }).boss.active, undefined, {
      timeout: 60_000,
    });

    const fight = await page.evaluate(() => (window as { fight?: any }).fight);
    expect(fight.marks).toEqual([0.75, 0.5, 0.25, 0.1]);
    expect(fight.sons).toEqual([
      ['son1', 16],
      ['son2', 22],
      ['son3', 24],
    ]);
    const alone = ['', 'Haradhon, Vessel of the Curse'];
    const behind = (son: string) => ['Haradhon, Vessel of the Curse', `Shadow of the ${son} Son`];
    expect(fight.bars.slice(0, 6), 'his own bar at the top while a son fights').toEqual([
      behind('Youngest'),
      alone,
      behind('Middle'),
      alone,
      behind('Eldest'),
      alone,
    ]);
    expect(fight.lowest, 'above a jump with the highest blow').toBeGreaterThan(211);
    expect(fight.strikes, 'one after the second son, three at the end').toBe(4);
    expect(fight.hurt).toBeGreaterThan(0);
    expect(fight.lit).toBe(true);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('a dash ends at an enemy or at spikes, and costs a heart', async ({ page }) => {
    const errors = collectErrors(page);
    await enterLevel(page, 'grove'); // so he knows what Bhola teaches
    const dashes = await page.evaluate(() => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      const { player, groups } = scene;
      // Frame by frame, because on a slow computer a single frame can outlast the dash.
      game.loop.sleep();
      let now = game.loop.time;
      const play = (frames: number) => {
        for (let i = 0; i < frames; i++) game.headlessStep((now += 1000 / 60), 1000 / 60);
      };
      return ['enemies', 'hazards'].map((what) => {
        const [target] = groups[what].getChildren();
        for (const enemy of [...groups.enemies.getChildren()]) {
          if (enemy !== target) enemy.destroy();
        }
        play(200); // he stands, and a hit is long over
        const from = player.x;
        target.tick = () => {}; // it stands still before him
        target.body.reset(from + 80, player.body.bottom - (target.body.bottom - target.y) - 1);

        let lost = 0;
        let farthest = from;
        scene.damagePlayer = (hearts: number) => (lost += hearts);
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown' }));
        for (let i = 0; i < 40; i++) {
          play(1);
          farthest = Math.max(farthest, player.x);
        }
        return { lost, through: farthest >= target.x, dashed: farthest - from, x: player.x - from };
      });
    });
    for (const { lost, through, dashed, x } of dashes) {
      expect({ lost, through }).toEqual({ lost: 1, through: false });
      expect(dashed).toBeGreaterThan(30);
      expect(x, 'thrown back').toBeLessThan(dashed);
    }
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('a bat hangs still after its swoop', async ({ page }) => {
    const errors = collectErrors(page);
    await enterLevel(page, 'grove');
    await page.evaluate(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      const enemies = [...scene.groups.enemies.getChildren()];
      const bat = enemies.filter((enemy: any) => enemy.texture.key === 'enemy-bat').pop();
      for (const enemy of enemies) if (enemy !== bat) enemy.destroy();
      const { body } = scene.player;
      body.reset(bat.x - 120, 480 - (body.bottom - scene.player.y) - 1);
      (window as { bat?: any }).bat = bat;
    });
    const phase = (name: string) =>
      page.waitForFunction((name) => {
        const { bat } = window as { bat?: any };
        const now = bat.scene.time.now;
        const { x, y } = bat.body.velocity;
        const still = now > bat.swoopUntil + 50 && now < bat.hangUntil - 700;
        if (name === 'swoops') return now < bat.swoopUntil && Math.hypot(x, y) > 150;
        return still && { x: bat.x, y: bat.y };
      }, name);
    await phase('swoops');
    const before = await (await phase('hangs still')).jsonValue();
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => {
      const { bat } = window as { bat?: any };
      return { x: bat.x, y: bat.y };
    });
    expect(after).toEqual(before);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('a bat of the Thicket swoops through the hero once and is gone', async ({ page }) => {
    const errors = collectErrors(page);
    await enterLevel(page, 'thicket');

    // Two others are struck down: one leaves five coins, the other a gem. One in five does.
    const loot = await page.evaluate(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      const { enemies, coins } = scene.groups;
      const bats = enemies.getChildren().filter((e: any) => e.texture.key === 'enemy-bat-gold');
      const { random } = Math;
      const left = [0.21, 0.19].map((roll) => {
        const before = coins.getLength();
        Math.random = () => roll;
        scene.strikeEnemy(bats.pop(), 99);
        return coins
          .getChildren()
          .slice(before)
          .map((coin: any) => Boolean(coin.isGem));
      });
      Math.random = random;
      return left;
    });
    expect(loot).toEqual([Array(5).fill(false), [true]]);

    await page.evaluate(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      const enemies = [...scene.groups.enemies.getChildren()];
      const bat = enemies.find((enemy: any) => enemy.texture.key === 'enemy-bat-gold');
      for (const enemy of enemies) if (enemy !== bat) enemy.destroy();
      const { body } = scene.player;
      // On the ground where the stage begins.
      const { map, playerStart } = scene.levelDef;
      const floor = map.findIndex((row: string) => row[playerStart.x] === '#') * 32;
      body.reset(bat.x + 200, floor - (body.bottom - scene.player.y) - 1);
      const swoop = { from: bat.x, to: 0, hurt: 0 };
      scene.damagePlayer = () => swoop.hurt++;
      scene.events.on('update', () => bat.active && (swoop.to = bat.x));
      Object.assign(window, { bat, swoop });
    });
    await page.waitForFunction(() => !(window as { bat?: any }).bat.active);
    const { from, to, hurt } = await page.evaluate(() => (window as { swoop?: any }).swoop);
    expect(to - from, 'flies on past the hero').toBeGreaterThan(230);
    expect(hurt).toBeGreaterThan(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('the fog of the Thicket is thin around the hero, wherever he goes', async ({ page }) => {
    const errors = collectErrors(page);
    await enterLevel(page, 'thicket');
    for (const tiles of [0, 14]) {
      await page.evaluate((tiles) => {
        const { player } = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
        player.body.reset(player.x + tiles * 32, player.y - tiles * 8);
      }, tiles);
      await page.waitForTimeout(300);
      // How much it hides at the hero and at both edges of the screen, from 0 to 255.
      const [hero, left, right] = await page.evaluate(() => {
        const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
        const { image, texture } = scene.fog;
        const { player, cameras } = scene;
        const row = Math.round((player.y - image.y) / image.scaleY);
        return [player.x, cameras.main.scrollX, cameras.main.scrollX + 959].map((x) => {
          const column = Math.round((x - image.x) / image.scaleX);
          return texture.context.getImageData(column, row, 1, 1).data[3];
        });
      });
      expect(hero).toBeLessThan(40);
      if (tiles) expect(left).toBe(255);
      expect(right).toBe(255);
    }
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('nobody gets through spikes heart by heart', async ({ page }) => {
    const errors = collectErrors(page);
    await enterLevel(page, 'grove');
    await page.evaluate(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      for (const enemy of [...scene.groups.enemies.getChildren()]) enemy.destroy();
      const { map } = scene.levelDef;
      const row = map.findIndex((line: string) => line.includes('^'));
      const edge = map[row].indexOf('^') * 32;
      const { body } = scene.player;
      body.reset(edge - 90, (row + 1) * 32 - (body.bottom - scene.player.y) - 1);
      const spikes = { edge, backTo: [] as number[] };
      scene.damagePlayer = () => spikes.backTo.push(scene.safe.x);
      Object.assign(window, { spikes });
    });
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => (window as { spikes?: any }).spikes.backTo.length >= 4);
    await page.keyboard.up('ArrowRight');
    const { edge, backTo } = await page.evaluate(() => (window as { spikes?: any }).spikes);
    // He blinks after a hit and runs on into the spikes. He is still put back to where they begin.
    for (const x of backTo) expect(x).toBeLessThan(edge);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('he gets up a wall that he presses against, and cannot hang on it', async ({ page }) => {
    const errors = collectErrors(page);
    await enterLevel(page, 'ghat');
    // At the wall of three tiles where the low ground ends.
    const wall = await page.evaluate(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      for (const enemy of [...scene.groups.enemies.getChildren()]) enemy.destroy();
      const { map } = scene.levelDef;
      const top = (x: number) => map.findIndex((row: string) => row[x] === '#');
      const x = 28;
      const { body } = scene.player;
      body.reset(x * 32 - 12, top(x - 1) * 32 - (body.bottom - scene.player.y) - 1);
      const seen = { below: top(x - 1) * 32, above: top(x) * 32, stoodAt: new Set<number>() };
      scene.events.on('update', () => {
        if (body.blocked.down) seen.stoodAt.add(Math.round(body.bottom));
      });
      Object.assign(window, { seen });
      return { below: seen.below, above: seen.above };
    });
    expect(wall.below - wall.above).toBe(3 * 32);
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => (window as { seen?: any }).seen.stoodAt.size > 0);
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => {
      const { seen } = window as { seen?: any };
      return seen.stoodAt.has(seen.above);
    });
    await page.keyboard.up('ArrowUp');
    await page.keyboard.up('ArrowRight');
    const stoodAt = await page.evaluate(() => [...(window as { seen?: any }).seen.stoodAt]);
    expect(stoodAt.sort()).toEqual([wall.above, wall.below].sort());
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
