// Shared breakpoint for the Phaser menu and the moving Three.js backdrop.
export const stacked = (w: number, h: number) => h > w * 1.2 || (w < 760 && h > w * 0.88);

export function menuLayout(w: number, h: number) {
  const portrait = stacked(w, h);
  const scale = Math.min(1.28, portrait ? (w - 40) / 346 : (w * 0.39) / 424, h / (portrait ? 842 : 630));
  const x = portrait ? w / 2 : w * 0.087 + 172 * scale;
  const y = portrait ? h * 0.654 : h * 0.5;
  return { x, y, scale, portrait };
}
