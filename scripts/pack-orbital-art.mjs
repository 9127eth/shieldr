// Deterministic extraction/packing only. Artwork is generated with the image API.
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';

const pixelArt = process.argv.includes('--pixel');
const theme = process.argv.includes('--atomic') ? 'atomic' : 'orbital';
const skinId = `${theme}-${pixelArt ? '16' : 'hd'}`;
const source = `output/imagegen/${theme}${pixelArt ? '-16' : ''}-production`;
const dest = `public/assets/skins/${skinId}`;
const atlasWidth = pixelArt ? 512 : 2048;
const pixelSizes = { drone: 24, rocket: 28, shooter: 24, splitter: 32, miniDrone: 16, phaser: 28, shieldBreaker: 40, carrier: 56, siege: 48, planet: 96, shield: 128, emitter: 24, itemOrb: 32, duration: 32, width: 40 };
const pickups = ['itemOrb', 'duration', 'width'];
const orbitalSource = `output/imagegen/orbital${pixelArt ? '-16' : ''}-production`;
const sheetCache = new Map();
await mkdir(dest, { recursive: true });
const names = ['drone', 'rocket', 'shooter', 'splitter', 'miniDrone', 'phaser', 'shieldBreaker', 'carrier', 'siege'];
const items = ['gravityField', 'timeBender', 'healthSurge', 'starBomb', 'timeFreeze', 'starShield', 'cardinalRift', 'duration', 'width'];
const frames = {};
const pieces = [];
let cursorX = 2, cursorY = 2, rowH = 0;

async function extract(file, columns, rows, index, base = source) {
  const path = `${base}/${file}`;
  if (!sheetCache.has(path)) sheetCache.set(path, await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true }));
  const { data, info: meta } = sheetCache.get(path);
  const col = index % columns, row = Math.floor(index / columns);
  // Generated icon rows are not perfectly equidistant. Cut in the empty gutter,
  // otherwise the upper rim of the bottom row falls into the preceding cell.
  const rowBoundary = n => {
    const ideal = Math.round(n * meta.height / rows);
    if (file !== 'icons-source.png' || n === 0 || n === rows) return ideal;
    for (let d = 0; d < meta.height / rows * 0.2; d++) for (const y of [ideal - d, ideal + d]) {
      let empty = true;
      for (let x = 0; x < meta.width; x++) {
        const p = (y * meta.width + x) * 4;
        if (data[p + 3] && Math.max(data[p], data[p + 1], data[p + 2]) > 25) { empty = false; break; }
      }
      if (empty) return y;
    }
    throw Error(`No safe row gutter in ${path} near ${ideal}`);
  };
  const left = Math.round(col * meta.width / columns), top = rowBoundary(row);
  const width = Math.round((col + 1) * meta.width / columns) - left;
  const height = rowBoundary(row + 1) - top;
  return sharp(data, { raw: meta }).extract({ left, top, width, height }).raw().toBuffer({ resolveWithObject: true });
}

// Only exterior near-black pixels are removed, preserving dark opaque hull panels.
// The generated black matte is not part of the playable texture.
function cutout({ data, info }) {
  const { width: w, height: h } = info;
  const visited = new Uint8Array(w * h), queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  const add = i => {
    if (visited[i]) return;
    const p = i * 4;
    if (Math.max(data[p], data[p + 1], data[p + 2]) > 25) return;
    visited[i] = 1; queue[tail++] = i;
  };
  for (let x = 0; x < w; x++) { add(x); add((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { add(y * w); add(y * w + w - 1); }
  while (head < tail) {
    const i = queue[head++], x = i % w, y = Math.floor(i / w);
    if (x) add(i - 1); if (x < w - 1) add(i + 1);
    if (y) add(i - w); if (y < h - 1) add(i + w);
  }
  for (let i = 0; i < w * h; i++) if (visited[i]) data[i * 4 + 3] = 0;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  if (x1 <= x0 || y1 <= y0) throw Error('Empty sprite');
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 });
}

async function pack(name, pipeline, maxSize = 256) {
  if (pixelArt) maxSize = pixelSizes[name] ?? 24;
  const { data, info } = await pipeline.resize({ width: maxSize, height: maxSize, fit: 'inside', withoutEnlargement: true, kernel: pixelArt ? 'nearest' : 'lanczos3' })
    .png(pixelArt ? { palette: true, colours: 32, dither: 0 } : {}).toBuffer({ resolveWithObject: true });
  // Transparent pixels must live INSIDE the sampled frame, not just between
  // atlas entries. Content dimensions keep this margin from shrinking artwork.
  const padding = pickups.includes(name) ? (pixelArt ? 2 : 8) : 0;
  const w = info.width + padding * 2, h = info.height + padding * 2;
  if (cursorX + w + 2 > atlasWidth) { cursorX = 2; cursorY += rowH + 4; rowH = 0; }
  frames[name] = { frame: { x: cursorX, y: cursorY, w, h }, rotated: false, trimmed: false, spriteSourceSize: { x: 0, y: 0, w, h }, sourceSize: { w, h }, contentSize: { w: info.width, h: info.height } };
  pieces.push({ input: data, left: cursorX + padding, top: cursorY + padding });
  cursorX += w + 4; rowH = Math.max(rowH, h);
}

for (const [i, name] of names.entries()) await pack(name, cutout(await extract('ships-source.png', 3, 3, i)));
for (const [i, name] of ['planet', 'shield', 'emitter', 'itemOrb'].entries()) {
  if (theme === 'atomic' && name === 'itemOrb') continue;
  const base = theme === 'atomic' && ['shield', 'emitter'].includes(name) ? orbitalSource : source;
  await pack(name, cutout(await extract('world-source.png', 2, 2, i, base)), 512);
}
for (const [i, name] of items.entries()) {
  if (theme === 'atomic' && pickups.includes(name)) continue;
  await pack(name, cutout(await extract('icons-source.png', 3, 3, i)), 128);
}
if (theme === 'atomic') for (const [i, name] of pickups.entries()) {
  await pack(name, cutout(await extract('pickups-v2-source.png', 2, 2, i)), 256);
}
const atlasH = Math.ceil((cursorY + rowH + 2) / 4) * 4;
await sharp({ create: { width: atlasWidth, height: atlasH, channels: 4, background: '#00000000' } }).composite(pieces).png().toFile(`${dest}/objects.png`);
await writeFile(`${dest}/objects.json`, JSON.stringify({ frames, meta: { image: 'objects.png', size: { w: atlasWidth, h: atlasH }, scale: '1' } }, null, 2));

// Fixed 256x256 VFX cells preserve each animation's scale and anchor across frames.
const tintable = await sharp(`${source}/effects-source.png`).extract({ left: 0, top: 512, width: 1024, height: 512 }).grayscale().toColourspace('srgb').png().toBuffer();
const effectsComposite = await sharp(`${source}/effects-source.png`).composite([{ input: tintable, left: 0, top: 512 }]).png().toBuffer();
const { data: pixels, info: size } = await sharp(effectsComposite)
  .resize(pixelArt ? 256 : 1024, pixelArt ? 256 : 1024, { kernel: pixelArt ? 'nearest' : 'lanczos3' })
  .ensureAlpha().raw().toBuffer({ resolveWithObject: true });

// The source stores light on opaque black. A transparent Phaser canvas must let
// the 3D world show through, even where there is no Phaser backdrop to blend with.
// Undo the black matte so premultiplication restores the original light intensity.
for (let i = 0; i < pixels.length; i += 4) {
  const peak = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
  if (peak <= 2) {
    pixels.fill(0, i, i + 4); // Discard near-black noise in the frame gutters.
    continue;
  }
  for (let c = i; c < i + 3; c++) pixels[c] = Math.round(pixels[c] * 255 / peak);
  pixels[i + 3] = peak;
}
await sharp(pixels, { raw: size }).png(pixelArt ? { palette: true, colours: 32, dither: 0 } : {})
  .toFile(`${dest}/effects.png`);
const background = sharp(`${source}/space-source.png`);
if (pixelArt) background.resize(384, 256, { kernel: 'nearest' });
await background.webp(pixelArt ? { lossless: true } : { quality: 82 }).toFile(`${dest}/space.webp`);
await writeFile(`${dest}/manifest.json`, JSON.stringify({
  id: skinId, label: `${theme === 'atomic' ? 'Atomic Arcade' : 'Orbital Forged'} · ${pixelArt ? '16-bit' : 'High fidelity'}`, requestedModel: 'gpt-image-2.5-sunburst',
  objects: Object.keys(frames), effects: { frameWidth: pixelArt ? 64 : 256, frameHeight: pixelArt ? 64 : 256, explosion: [0, 1, 2, 3], impact: [4, 5, 6, 7], engine: [8, 9, 10, 11], projectile: [12, 13, 14, 15] },
  notes: 'Static hulls share a named atlas; animation sheets provide engine, projectile, impact and explosion frames. Physics dimensions are owned by GameScene, independent of textures.'
}, null, 2));
console.log(`Packed ${Object.keys(frames).length} named sprites, 16 animation frames and space background into ${dest}`);
