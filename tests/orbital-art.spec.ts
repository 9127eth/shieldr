import { test, expect } from '@playwright/test';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';

test('keeps complete pickup outlines and reuses the matching Orbital shield', async ({ page }, testInfo) => {
  const skin = testInfo.project.metadata.skin;
  const root = `public/assets/skins/${skin}`;
  const atlas = JSON.parse(await readFile(`${root}/objects.json`, 'utf8'));
  for (const name of ['itemOrb', 'duration', 'width']) {
    const { x: left, y: top, w: width, h: height } = atlas.frames[name].frame;
    const { data } = await sharp(`${root}/objects.png`).extract({ left, top, width, height }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    // A pulse, rotation or linear texture sample must never meet an opaque frame edge.
    for (let x = 0; x < width; x++) {
      expect(data[x * 4 + 3]).toBe(0);
      expect(data[((height - 1) * width + x) * 4 + 3]).toBe(0);
    }
    for (let y = 0; y < height; y++) {
      expect(data[y * width * 4 + 3]).toBe(0);
      expect(data[(y * width + width - 1) * 4 + 3]).toBe(0);
    }
  }
  const originalRoot = `public/assets/skins/${skin.replace('atomic', 'orbital')}`;
  const original = JSON.parse(await readFile(`${originalRoot}/objects.json`, 'utf8'));
  for (const name of ['shield', 'emitter']) {
    const pixels = async (dir: string, frame: { x: number; y: number; w: number; h: number }) =>
      sharp(`${dir}/objects.png`).extract({ left: frame.x, top: frame.y, width: frame.w, height: frame.h }).ensureAlpha().raw().toBuffer();
    expect((await pixels(root, atlas.frames[name].frame)).equals(await pixels(originalRoot, original.frames[name].frame))).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(async () => (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.getScene('MenuScene').scene.start('GameScene', { mode: 'practice' }));
  await page.waitForFunction(async () => (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.isActive('GameScene'));
  await page.evaluate(async () => {
    const s = (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.getScene('GameScene');
    s.spawnQ = []; s.state = 'paused';
    s.spawnItemBox(); s.itemBox.gfx.setPosition(s.cx, s.cy - 145).setScale(1.15);
    s.createOrb('duration', false).gfx.setPosition(s.cx - 85, s.cy + 120).setScale(1.1);
    s.createOrb('width', false).gfx.setPosition(s.cx + 85, s.cy + 120).setScale(1.1);
    s.placeField(s.cx, s.cy + 200); s.updateFields(0);
  });
  await page.waitForTimeout(100);
  const footprints = await page.evaluate(async () => {
    const s = (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.getScene('GameScene');
    return [s.itemBox.gfx, ...s.orbs.map((o: any) => o.gfx)].map(g => {
      const image = s.art.bindings.get(g).image;
      const c = image.frame.customData.contentSize;
      return Math.max(c.w * image.scaleX, c.h * image.scaleY);
    });
  });
  expect(footprints[0]).toBeCloseTo(42 * 1.2 * 1.15);
  expect(footprints[1]).toBeCloseTo(34 * 1.2 * 1.1);
  expect(footprints[2]).toBeCloseTo(34 * 1.2 * 1.1);
  await page.screenshot({ path: `output/imagegen/${testInfo.project.metadata.artOutput}/pickups-v2-gameplay.png` });
});

test.beforeEach(async ({ page }, testInfo) => {
  // The jam badge is external to gameplay; keep regressions independent of its service.
  await page.route('https://vibejam.cc/**', route => route.fulfill({ contentType: 'application/javascript', body: '' }));
  await page.addInitScript(skin => {
    localStorage.setItem('shieldr_intro', '1');
    localStorage.setItem('shieldr_item_intro', '1');
    localStorage.setItem('shieldr_vol', '0');
    if (!localStorage.getItem('shieldr_skin')) localStorage.setItem('shieldr_skin', skin);
  }, testInfo.project.metadata.skin);
  await page.goto('/');
  await page.waitForFunction(async () => {
    const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
    return game.scene.isActive('MenuScene') && !!game.scene.getScene('MenuScene').skinControls;
  });
});

test('loads both complete skins with their correct frame sizes and filtering', async ({ page }, testInfo) => {
  const result = await page.evaluate(async () => {
    const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
    const s = game.scene.getScene('MenuScene');
    return {
      skins: ['atomic-hd', 'atomic-16'].map(id => ({
        frames: game.textures.get(`${id}-objects`).getFrameNames().length,
        effects: game.textures.get(`${id}-effects`).frameTotal - 1,
        frameWidth: game.textures.get(`${id}-effects`).get(0).width,
        filter: game.textures.get(`${id}-objects`).source[0].scaleMode,
      })),
      selected: s.art.skin.id,
    };
  });
  expect(result).toEqual({ skins: [
    { frames: 22, effects: 16, frameWidth: 256, filter: 0 },
    { frames: 22, effects: 16, frameWidth: 64, filter: 1 },
  ], selected: testInfo.project.metadata.skin });
  await page.screenshot({ path: `output/imagegen/${testInfo.project.metadata.artOutput}/menu-preview.png` });
});

test('renders every enemy, pickups and shield; freezes animation during pause', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.evaluate(async () => {
    const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
    game.scene.getScene('MenuScene').scene.start('GameScene', { mode: 'practice' });
  });
  await page.waitForFunction(async () => (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.isActive('GameScene'));
  await page.evaluate(async () => {
    const s = (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.getScene('GameScene');
    s.spawnQ = [];
    const types = ['drone','rocket','shooter','splitter','miniDrone','phaser','shieldBreaker','carrier','siege'];
    types.forEach((type, i) => {
      const angle = i / types.length * Math.PI * 2;
      const x = s.cx + Math.cos(angle) * 200, y = s.cy + Math.sin(angle) * 200;
      const e = s.spawnEnemyAt(type, x, y);
      e.gfx.setPosition(x, y).setRotation(angle + Math.PI);
    });
    s.spawnItemBox(); s.itemBox.gfx.setPosition(s.cx + 90, s.cy + 70);
    s.createOrb('duration', false, 0).gfx.setPosition(s.cx - 95, s.cy + 80);
    s.createOrb('width', false, 0).gfx.setPosition(s.cx - 95, s.cy - 80);
    s.itemQueue = [{ item: 'gravityField' }, { item: 'starBomb' }];
    s.drawItemQueue();
    s.placeField(s.cx + 90, s.cy - 70);
    s.updateFields(0);
    s.state = 'paused';
  });
  await page.waitForTimeout(100);
  const before = await page.evaluate(async () => {
    const s = (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.getScene('GameScene');
    return { clock: s.art.clock, bindings: s.art.bindings.size, engine: [...s.art.bindings.values()][0].engine.frame.name };
  });
  await page.waitForTimeout(200);
  const after = await page.evaluate(async () => (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.getScene('GameScene').art.clock);
  expect(after).toBe(before.clock);
  expect(before.bindings).toBeGreaterThanOrEqual(21);
  expect(errors).toEqual([]);
  await page.screenshot({ path: `output/imagegen/${testInfo.project.metadata.artOutput}/gameplay-preview.png` });
});

test('preserves shield collisions, breaker damage states and projectile reflection', async ({ page }) => {
  await page.evaluate(async () => (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.getScene('MenuScene').scene.start('GameScene', { mode: 'practice' }));
  await page.waitForFunction(async () => (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.isActive('GameScene'));
  const result = await page.evaluate(async () => {
    const s = (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.getScene('GameScene');
    s.state = 'paused'; s.spawnQ = [];
    s.placeField(s.cx + 150, s.cy);
    const ff = s.fields[0];
    const e = s.spawnEnemyAt('shieldBreaker', ff.mx, ff.my);
    s.checkCollisions();
    const first = { hits: e.hitsRemaining, fields: s.fields.length, enemies: s.enemies.length };
    e.x += 100;
    s.placeField(ff.mx, ff.my);
    e.x = ff.mx;
    s.checkCollisions();
    const removed = !s.enemies.includes(e) && !s.art.bindings.has(e.gfx);
    const shooter = s.spawnEnemyAt('shooter', s.cx + 160, s.cy);
    s.fireEnemyProjectile(shooter);
    const p = s.projectiles[0]; s.reflectProjectile(p);
    return { first, removed, friendly: p.friendly, framesValid: s.art.bindings.get(p.gfx).image.texture.key === s.art.skin.effects };
  });
  expect(result).toEqual({ first: { hits: 1, fields: 0, enemies: 1 }, removed: true, friendly: true, framesValid: true });
});

test('restarts scenes without retaining art listeners or orphan sprites', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
    return game.scene.getScene('MenuScene').scale.listenerCount('resize');
  });
  for (let i = 0; i < 3; i++) {
    await page.evaluate(async () => (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.getScene('MenuScene').scene.start('GameScene', { mode: 'practice' }));
    await page.waitForTimeout(60);
    await page.evaluate(async () => (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.getScene('GameScene').scene.start('MenuScene'));
    await page.waitForTimeout(60);
  }
  const after = await page.evaluate(async () => {
    const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
    const s = game.scene.getScene('MenuScene');
    return { resize: s.scale.listenerCount('resize'), postUpdate: s.events.listenerCount('postupdate') };
  });
  expect(after.resize).toBe(result);
  expect(after.postUpdate).toBe(1);
});

test('fits the skin selector on a narrow phone screen', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(100);
  const bounds = await page.evaluate(async () => {
    const s = (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.getScene('MenuScene');
    const b = s.skinControls.getBounds();
    return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
  });
  expect(bounds.left).toBeGreaterThanOrEqual(0);
  expect(bounds.right).toBeLessThanOrEqual(390);
  expect(bounds.bottom).toBeLessThanOrEqual(844);
  await page.screenshot({ path: `output/imagegen/${testInfo.project.metadata.artOutput}/mobile-preview.png` });
});

test('collects pickups, activates every item and survives game-over/retry', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.evaluate(async () => {
    const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
    game.scene.getScene('MenuScene').scene.start('GameScene', { mode: 'practice' });
  });
  await page.waitForFunction(async () => (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.isActive('GameScene'));
  const result = await page.evaluate(async () => {
    const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
    const s = game.scene.getScene('GameScene');
    s.spawnQ = [];
    const orb = s.createOrb('duration', false);
    s.collectOrb(orb, s.orbs.indexOf(orb));
    const cleaned = !s.art.bindings.has(orb.gfx);
    s.spawnItemBox(); s.collectItemBox();
    const items = ['gravityField', 'timeBender', 'healthSurge', 'starBomb', 'timeFreeze', 'starShield', 'cardinalRift'];
    for (const item of items) {
      s.itemQueue = [{ item }, { item: null }];
      s.drawItemQueue(); s.useItem(s.cx + 100, s.cy);
    }
    s.placeField(s.cx + 120, s.cy);
    s.updateFields(16); s.updateGravityFields(16);
    return { cleaned, duration: s.durStacks, pickupGone: s.itemBox === null, itemsUsed: s.runStats.itemsUsed };
  });
  expect(result).toEqual({ cleaned: true, duration: 1, pickupGone: true, itemsUsed: 7 });
  await page.evaluate(async () => {
    const s = (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.getScene('GameScene');
    s.scene.start('GameOverScene', { mode: 'practice', runStats: s.runStats });
  });
  await page.waitForFunction(async () => (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.isActive('GameOverScene'));
  await page.waitForTimeout(100);
  await page.evaluate(async () => (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.getScene('GameOverScene').scene.start('GameScene', { mode: 'practice' }));
  await page.waitForFunction(async () => (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.isActive('GameScene'));
  expect(errors).toEqual([]);
});

test('switches skins through the menu and remembers the choice on reload and play', async ({ page }, testInfo) => {
  const initial = testInfo.project.metadata.skin;
  const target = initial === 'atomic-hd' ? 'atomic-16' : 'atomic-hd';
  const position = await page.evaluate(async (id) => {
    const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
    const s = game.scene.getScene('MenuScene');
    const label = id === 'atomic-16' ? '16-BIT' : 'HIGH FIDELITY';
    const button = s.skinControls.list.find((o: any) => o.text === label);
    const b = button.getBounds();
    return { x: b.centerX, y: b.centerY };
  }, target);
  await page.mouse.click(position.x, position.y);
  await page.waitForFunction(async (id) => {
    const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
    return game.scene.getScene('MenuScene').art.skin.id === id;
  }, target);
  await page.reload();
  await page.waitForFunction(async (id) => {
    const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
    return game.scene.isActive('MenuScene') && game.scene.getScene('MenuScene').art?.skin.id === id;
  }, target);
  await page.evaluate(async () => (await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src)).game.scene.getScene('MenuScene').scene.start('GameScene', { mode: 'practice' }));
  await page.waitForFunction(async (id) => {
    const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
    const s = game.scene.getScene('GameScene');
    return game.scene.isActive('GameScene') && s.art?.skin.id === id && s.planetSprite?.texture.key === `${id}-objects`;
  }, target);
  expect(await page.evaluate(() => localStorage.getItem('shieldr_skin'))).toBe(target);
});

test('preserves the rendering preference from the previous art direction', async ({ page }, testInfo) => {
  const expected = testInfo.project.metadata.skin;
  await page.evaluate(id => localStorage.setItem('shieldr_skin', id), expected === 'atomic-16' ? 'orbital-16' : 'orbital-hd');
  await page.reload();
  await page.waitForFunction(async (id) => {
    const { game } = await import(document.querySelector<HTMLScriptElement>('script[src*="/src/main.ts"]')!.src);
    const s = game.scene.getScene('MenuScene');
    return game.scene.isActive('MenuScene') && s.art?.skin.id === id && s.subtitleText?.text === 'ATOMIC ARCADE';
  }, expected);
});
