import Phaser from 'phaser';
import { enterOrbit, prefersOrbital } from '../art/view';
import { SKINS, selectedSkin } from '../art/skins';

export class BootScene extends Phaser.Scene {
  private status!: Phaser.GameObjects.Text;

  constructor() { super('BootScene'); }

  preload() {
    const { width, height } = this.scale;
    this.add.text(width / 2, height / 2 - 35, prefersOrbital() ? 'ORBITAL 3D' : selectedSkin().theme, { fontFamily: 'system-ui', fontSize: '24px', color: '#e3f0ff' }).setOrigin(0.5);
    const status = this.add.text(width / 2, height / 2 + 12, 'Preparing fleet…', { fontFamily: 'system-ui', fontSize: '14px', color: '#7faccb' }).setOrigin(0.5);
    this.status = status;
    this.load.on('progress', (progress: number) => status.setText(`Preparing fleet · ${Math.round(progress * 100)}%`));
    this.load.on('loaderror', () => {
      this.registry.set('artLoadFailed', true);
      status.setText('Artwork could not load. Click to retry.');
    });
    this.registry.set('artLoadFailed', false);
    for (const skin of SKINS.filter(s => s.available)) {
      const base = `${import.meta.env.BASE_URL}assets/skins/${skin.id}`;
      this.load.atlas(skin.objects, `${base}/objects.png`, `${base}/objects.json`);
      this.load.spritesheet(skin.effects, `${base}/effects.png`, { frameWidth: skin.effectFrameSize, frameHeight: skin.effectFrameSize });
      this.load.image(skin.space, `${base}/space.webp`);
    }
  }

  async create() {
    if (this.registry.get('artLoadFailed')) {
      this.input.once('pointerdown', () => this.scene.restart());
      return;
    }
    for (const skin of SKINS.filter(s => s.available)) {
      const filter = skin.pixelArt ? Phaser.Textures.FilterMode.NEAREST : Phaser.Textures.FilterMode.LINEAR;
      this.textures.get(skin.objects).setFilter(filter);
      this.textures.get(skin.effects).setFilter(filter);
      this.textures.get(skin.space).setFilter(filter);
      for (const [name, start, repeat, rate] of [['explosion', 0, 0, 12], ['impact', 4, 0, 16], ['engine', 8, -1, 12], ['projectile', 12, -1, 12]] as const) {
        const key = `${skin.id}-${name}`;
        if (!this.anims.exists(key)) this.anims.create({ key, frames: this.anims.generateFrameNumbers(skin.effects, { start, end: start + 3 }), frameRate: rate, repeat });
      }
    }
    if (prefersOrbital()) {
      this.status.setText('Loading 3D models…');
      await enterOrbit();
    }
    this.scene.start('MenuScene');
  }
}
