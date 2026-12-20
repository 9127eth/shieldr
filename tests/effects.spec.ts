import { test, expect } from '@playwright/test';
import sharp from 'sharp';

test('every explosion, impact, engine and shot has clear edges and a soft glow', async ({}, info) => {
  const skin = info.project.metadata.skin;
  const { data, info: image } = await sharp(`public/assets/skins/${skin}/effects.png`)
    .ensureAlpha().extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
  const size = image.width / 4;
  for (let frame = 0; frame < 16; frame++) {
    const left = (frame % 4) * size;
    const top = Math.floor(frame / 4) * size;
    let edge = 0, peak = 0, soft = false;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const alpha = data[(top + y) * image.width + left + x];
        if (x === 0 || y === 0 || x === size - 1 || y === size - 1) edge = Math.max(edge, alpha);
        if (alpha > 0 && alpha < 255) soft = true;
        peak = Math.max(peak, alpha);
      }
    }
    expect(edge, `${skin} frame ${frame} border`).toBe(0);
    expect(soft, `${skin} frame ${frame} glow`).toBe(true);
    expect(peak, `${skin} frame ${frame} highlight`).toBeGreaterThan(200);
  }
});
