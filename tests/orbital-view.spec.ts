import { test, expect, type Page } from '@playwright/test';

async function menu(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
          return game.scene.isActive('MenuScene') && game.scene.getScene('MenuScene').skinControls?.active;
        }),
      { timeout: 10000 },
    )
    .toBe(true);
}

async function gameReady(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
        return game.scene.isActive('GameScene') && game.scene.getScene('GameScene').state === 'playing';
      }),
    )
    .toBe(true);
}

async function choose(page: Page, choice: string | number) {
  const [x, y] = await page.evaluate(async (choice) => {
    const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
    const s = game.scene.getScene('MenuScene');
    if (typeof choice === 'number') return [s.menuButtons[choice].x, s.menuButtons[choice].y];
    const box = s.skinControls.list.find((obj: any) => obj.text === choice).getBounds();
    return [box.centerX, box.centerY];
  }, choice);
  await page.mouse.click(x, y);
}

test.beforeEach(async ({ page }) => {
  await page.route('https://vibejam.cc/**', (route) => route.fulfill({ body: '' }));
});

test('opens a fresh profile in 3D and restores the last menu choice', async ({ page }, info) => {
  await page.goto('/');
  await menu(page);
  const canvas = page.locator('#orbital-view');
  await expect(canvas).toBeVisible();
  await page.locator('#username-submit').click();

  const skin = info.project.metadata.skin;
  await choose(page, skin === 'atomic-16' ? '16-BIT' : 'HIGH FIDELITY');
  await expect(canvas).toHaveCount(0);
  await page.reload();
  await menu(page);
  await expect(canvas).toHaveCount(0);
  expect(await page.evaluate(async () => {
    const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
    return game.scene.getScene('MenuScene').art.skin.id;
  })).toBe(skin);

  await choose(page, 'ORBITAL 3D');
  await expect(canvas).toBeVisible({ timeout: 15000 });
  await page.reload();
  await menu(page);
  await expect(canvas).toBeVisible();
});

async function returningPlayer(page: Page, skin: string) {
  await page.addInitScript((skin) => {
    localStorage.shieldr_intro = localStorage.shieldr_item_intro = '1';
    localStorage.shieldr_vol = '0';
    localStorage.shieldr_skin ??= skin;
  }, skin);
}

test('honors an older Classic style and restores each view on narrow screens', async ({ page }, info) => {
  await returningPlayer(page, info.project.metadata.skin);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.text().includes('Shader Error')) errors.push(msg.text());
  });
  const assets: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/assets/orbital/')) assets.push(r.url());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await menu(page);
  expect(assets).toEqual([]);
  await choose(page, 'ORBITAL 3D');
  const canvas = page.locator('#orbital-view');
  await expect(canvas).toBeVisible({ timeout: 15000 });
  expect(assets.some((url) => url.endsWith('/fleet.glb'))).toBe(true);
  await page.reload();
  await menu(page);
  await expect(canvas).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => document.querySelector<HTMLCanvasElement>('#orbital-view')?.width === 844);
  expect(await page.evaluate(() => localStorage.shieldr_skin)).toBe(info.project.metadata.skin);
  await choose(page, info.project.metadata.skin === 'atomic-16' ? '16-BIT' : 'HIGH FIDELITY');
  await expect(canvas).toHaveCount(0);
  await page.reload();
  await menu(page);
  await expect(page.locator('#game-container canvas')).toHaveCount(1);
  expect(await page.evaluate(() => localStorage.shieldr_view)).toBe('classic');
  expect(errors).toEqual([]);
});

test('matches the real shield line, pauses, cleans up the fleet and keeps 3D on retry', async ({ page }, info) => {
  await returningPlayer(page, info.project.metadata.skin);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.text().includes('Shader Error')) errors.push(msg.text());
  });
  await page.goto('/');
  await menu(page);
  await choose(page, 'ORBITAL 3D');
  await expect(page.locator('#orbital-view')).toBeVisible({ timeout: 15000 });
  await choose(page, info.project.metadata.skin === 'atomic-hd' ? 1 : 0);
  await gameReady(page);
  await page.mouse.click(505, 515);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const s = (
          await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)
        ).game.scene.getScene('GameScene');
        return s.fields.length && s.art.view.targets.has(s.fields[0].gfx);
      }),
    )
    .toBe(true);
  await page.keyboard.press('Escape');
  const before = await page.evaluate(async () => {
    const s = (
      await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)
    ).game.scene.getScene('GameScene');
    const f = s.fields[0];
    const beam = s.art.view.targets.get(f.gfx);
    const points = beam.root.children
      .slice(0, 2)
      .map((head: any) => [
        Math.round(head.matrixWorld.elements[12]),
        Math.round(s.scale.height - head.matrixWorld.elements[13]),
      ]);
    const types = [
      'drone',
      'rocket',
      'shooter',
      'splitter',
      'miniDrone',
      'phaser',
      'shieldBreaker',
      'carrier',
      'siege',
    ];
    types.forEach((type, i) => s.spawnEnemyAt(type, 100 + i * 75, 200).gfx.setPosition(100 + i * 75, 200));
    s.createOrb('duration', false);
    s.createOrb('width', false);
    s.spawnItemBox();
    return {
      points,
      line: [
        [f.x1, f.y1],
        [f.x2, f.y2],
      ].map((pair) => pair.map(Math.round)),
      time: s.art.view.time.value,
    };
  });
  expect(before.points).toEqual(before.line);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const s = (
          await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)
        ).game.scene.getScene('GameScene');
        return s.art.view.targets.size >= 13;
      }),
    )
    .toBe(true);
  const result = await page.evaluate(async () => {
    const s = (
      await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)
    ).game.scene.getScene('GameScene');
    const f = s.fields[0],
      drone = s.enemies.find((e: any) => e.type === 'drone');
    drone.x = f.mx;
    drone.y = f.my;
    s.checkCollisions();
    const result = {
      paused: s.state,
      time: s.art.view.time.value,
      removed: !s.art.view.targets.has(drone.gfx),
      score: s.score,
    };
    s.togglePause();
    s.triggerGameOver();
    return result;
  });
  expect(result).toEqual({ paused: 'paused', time: before.time, removed: true, score: 50 });
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const g = (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game;
          return (
            g.scene.isActive('GameOverScene') &&
            g.scene.getScene('GameOverScene').children.list.some((o: any) => o.getByName?.('retry'))
          );
        }),
      { timeout: 8000 },
    )
    .toBe(true);
  await page.screenshot({ path: info.outputPath('results.png') });
  expect(errors).toEqual([]);
  const retry = await page.evaluate(async () => {
    const g = (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game;
    const s = g.scene.getScene('GameOverScene');
    const results = s.children.list.find((o: any) => o.getByName?.('retry'));
    const button = results.getByName('retry').getWorldTransformMatrix();
    return [button.tx, button.ty, s.art.view.targets.size];
  });
  expect(retry[2]).toBe(0);
  await page.mouse.click(retry[0], retry[1]);
  await gameReady(page);
  await expect(page.locator('#orbital-view')).toHaveCount(1);
  await expect(page.locator('#game-container canvas')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('keeps Classic playable when the optional renderer or fleet is unavailable', async ({ page }, info) => {
  await returningPlayer(page, info.project.metadata.skin);
  if (info.project.metadata.skin === 'atomic-hd') {
    await page.route('**/fleet.glb', (route) => route.abort());
  } else {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type: string, opts: any) {
        return type === 'webgl2' ? null : get.call(this, type, opts);
      } as typeof get;
    });
  }
  await page.addInitScript(() => {
    localStorage.shieldr_view = 'orbital';
  });
  await page.goto('/');
  await menu(page);
  expect(await page.evaluate(() => localStorage.shieldr_view)).toBe('orbital');
  await expect(page.locator('#orbital-view')).toHaveCount(0);
  await choose(page, 0);
  await gameReady(page);
  await page.mouse.click(450, 310);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
        return game.scene.getScene('GameScene').fields.length;
      }),
    )
    .toBe(1);
});
