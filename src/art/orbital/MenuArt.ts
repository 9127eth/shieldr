import Phaser from 'phaser';

const aqua = 0x6ff3ff;
const ice = 0xe9f5ff;
const navy = 0x061523;
const fontFamily = 'system-ui, sans-serif';
type Pt = [number, number];
type Graphics = Phaser.GameObjects.Graphics;

// A custom cut stencil. Each glyph is 64 units tall.
export function wordmark(scene: Phaser.Scene) {
  const g = scene.add.graphics().setDepth(10);
  const face = (x: number, coords: number[], color = ice) => {
    g.fillStyle(color);
    g.beginPath();
    for (let i = 0; i < coords.length; i += 2) {
      const px = x + coords[i] + (64 - coords[i + 1]) * 0.165;
      if (!i) g.moveTo(px, coords[i + 1]);
      else g.lineTo(px, coords[i + 1]);
    }
    g.closePath();
    g.fillPath();
  };
  face(
    0,
    [
      59, 0, 59, 13, 16, 13, 16, 25, 48, 25, 59, 35, 59, 53, 48, 64, 0, 64, 0, 51, 43, 51, 43, 39, 11, 39, 0, 29, 0, 11,
      11, 0,
    ],
  );
  face(67, [0, 0, 16, 0, 16, 25, 43, 25, 43, 0, 59, 0, 59, 64, 43, 64, 43, 39, 16, 39, 16, 64, 0, 64]);
  face(135, [0, 0, 16, 0, 16, 64, 0, 64]);
  face(160, [0, 0, 55, 0, 55, 13, 16, 13, 16, 26, 49, 26, 49, 38, 16, 38, 16, 51, 55, 51, 55, 64, 0, 64]);
  face(223, [0, 0, 16, 0, 16, 51, 51, 51, 51, 64, 0, 64]);
  face(281, [0, 0, 45, 0, 60, 15, 60, 49, 45, 64, 0, 64, 0, 21, 16, 21, 16, 51, 38, 51, 44, 45, 44, 19, 38, 13, 0, 13]);
  face(
    349,
    [
      0, 0, 48, 0, 60, 12, 60, 32, 49, 43, 16, 43, 16, 64, 0, 64, 0, 21, 16, 21, 16, 30, 41, 30, 44, 27, 44, 16, 41, 13,
      0, 13,
    ],
  );
  face(349, [29, 47, 49, 47, 64, 64, 43, 64], aqua);
  return g;
}

function line(g: Graphics, points: Pt[]) {
  g.beginPath();
  g.moveTo(...points[0]);
  for (const p of points.slice(1)) g.lineTo(...p);
  g.strokePath();
}

function outline(g: Graphics, width: number, height: number, cut: number) {
  const x = width / 2,
    y = height / 2;
  g.beginPath();
  g.moveTo(-x + cut, -y);
  g.lineTo(x, -y);
  g.lineTo(x, y - cut);
  g.lineTo(x - cut, y);
  g.lineTo(-x, y);
  g.lineTo(-x, -y + cut);
  g.closePath();
  g.fillPath();
  g.strokePath();
}

export function orbitalButton(scene: Phaser.Scene, name: string, index: number, onClick: () => void) {
  const group = scene.add.container(0, 0).setDepth(10);
  const plate = scene.add.graphics();
  const icon = scene.add.graphics().setX(-142);
  const label = scene.add
    .text(-114, 0, name, {
      fontFamily,
      fontSize: '16px',
      fontStyle: 'bold',
    })
    .setOrigin(0, 0.5)
    .setLetterSpacing(2)
    .setResolution(2);
  const draw = (hover: boolean) => {
    const primary = index === 0;
    const accent = primary ? navy : hover ? 0xffffff : aqua;
    plate.clear().fillStyle(primary ? (hover ? 0xcaffff : aqua) : hover ? 0x103049 : navy, primary ? 1 : 0.84);
    plate.lineStyle(1.3, primary || hover ? aqua : 0x527489, 0.94);
    outline(plate, 344, 54, 11);
    label.setColor(primary ? '#071622' : '#edfbff');
    icon.clear().lineStyle(2, accent).fillStyle(accent);
    if (primary) icon.fillTriangle(-7, -10, 9, 0, -7, 10);
    if (index === 1) {
      icon.strokeCircle(0, 0, 8);
      icon.fillCircle(0, 0, 2.4);
      for (let i = 0; i < 4; i++) {
        const x = Math.cos((i * Math.PI) / 2),
          y = Math.sin((i * Math.PI) / 2);
        icon.lineBetween(6 * x, 6 * y, 12 * x, 12 * y);
      }
    }
    if (index === 2) {
      line(icon, [
        [-7, -9],
        [7, -9],
        [6, 0],
        [3, 4],
        [-3, 4],
        [-6, 0],
        [-7, -9],
      ]);
      line(icon, [
        [-7, -6],
        [-11, -6],
        [-11, -2],
        [-6, 1],
      ]);
      line(icon, [
        [7, -6],
        [11, -6],
        [11, -2],
        [6, 1],
      ]);
      icon.lineBetween(0, 4, 0, 9).lineBetween(-6, 10, 6, 10);
    }
    if (index === 3) {
      icon.strokeCircle(0, 0, 10).fillCircle(0, -4, 1.45);
      icon.lineBetween(0, -0.5, 0, 5.5);
    }
    if (index === 4) {
      for (const y of [-6, 0, 6]) icon.lineBetween(-9, y, 9, y);
    }
    plate.lineStyle(1.8, accent, primary || hover ? 1 : 0.57);
    const x = hover ? 149 : 145;
    line(plate, [
      [x, -5],
      [x + 5, 0],
      [x, 5],
    ]);
  };
  draw(false);
  const hit = scene.add.rectangle(0, 0, 344, 54, 0, 0).setInteractive({ useHandCursor: true });
  hit
    .on('pointerover', () => draw(true))
    .on('pointerout', () => draw(false))
    .on('pointerdown', onClick);
  group.add([plate, icon, label, hit]);
  return group;
}

export function cubeIcon(g: Graphics, x: number, y: number, color: number) {
  g.lineStyle(1.3, color);
  line(g, [
    [x, y - 8],
    [x + 7, y - 4],
    [x + 7, y + 4],
    [x, y + 8],
    [x - 7, y + 4],
    [x - 7, y - 4],
    [x, y - 8],
  ]);
  line(g, [
    [x - 7, y - 4],
    [x, y],
    [x + 7, y - 4],
  ]);
  g.lineBetween(x, y, x, y + 8);
}
