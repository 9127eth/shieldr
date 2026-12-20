import Phaser from 'phaser';
import { SKINS, selectedSkin } from './skins';
import { orbital } from './view';

type Binding = { image: Phaser.GameObjects.Image; width: number; height: number; alpha: number; x: number; y: number; rotation: number; engine?: Phaser.GameObjects.Image; engineSize: number; engineColor: number; animated: boolean; animate: boolean };
type FrameData = { contentSize?: { w: number; h: number } };

// Screen keeps transparent texels neutral even on a translucent background.
// Phaser's WebGL ADD multiplies the backdrop by its own alpha across the quad.
const LIGHT_BLEND = Phaser.BlendModes.SCREEN;

/** Presentation adapter: the game retains ownership of positions, hitboxes and lifetimes. */
export class OrbitalArt {
  readonly view = orbital;
  readonly skin = this.view ? SKINS[0] : selectedSkin();
  clock = 0;
  private bindings = new Map<Phaser.GameObjects.Graphics, Binding>();
  private bursts: { sprite: Phaser.GameObjects.Image; born: number; start: number; duration: number }[] = [];
  private background: Phaser.GameObjects.Image;

  constructor(private scene: Phaser.Scene) {
    this.view?.start(scene.scene.key, scene.game.canvas);
    this.background = scene.add.image(0, 0, this.skin.space).setOrigin(0.5).setDepth(-2).setAlpha(0.65).setVisible(!this.view);
    this.resize();
    scene.scale.on('resize', this.resize, this);
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.sync, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.scale.off('resize', this.resize, this);
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.sync, this);
      this.view?.stop();
      this.bindings.clear();
      this.bursts = [];
    });
  }

  private resize() {
    const { width, height } = this.scene.scale;
    this.view?.resize(width, height);
    this.background.setPosition(width / 2, height / 2);
    const scale = Math.max(width / this.background.width, height / this.background.height);
    this.background.setScale(this.skin.pixelArt ? Math.ceil(scale) : scale);
  }

  image(x: number, y: number, name: string, width: number, depth = 1) {
    const image = this.scene.add.image(x, y, this.skin.objects, name).setDepth(depth);
    if (this.view && name === 'planet') image.setVisible(false);
    this.sizeImage(image, width);
    return image;
  }

  private contentSize(image: Phaser.GameObjects.Image) {
    return (image.frame.customData as FrameData).contentSize
      ?? { w: image.width, h: image.height };
  }

  private sizeImage(image: Phaser.GameObjects.Image, width: number, height?: number) {
    const content = this.contentSize(image);
    image.setDisplaySize(width * image.width / content.w, (height ?? width * content.h / content.w) * image.height / content.h);
  }

  pickup(g: Phaser.GameObjects.Graphics, name: string, extent: number) {
    if (this.view) return this.bind(g, name, extent);
    const frame = this.scene.textures.getFrame(this.skin.objects, name);
    const content = (frame.customData as FrameData).contentSize
      ?? { w: frame.width, h: frame.height };
    return this.bind(g, name, extent * content.w / Math.max(content.w, content.h));
  }

  bind(g: Phaser.GameObjects.Graphics, name: string, width: number, alpha = 1, height?: number, x = 0, y = 0, rotation = 0) {
    let binding = this.bindings.get(g);
    if (!binding) {
      const image = this.image(g.x, g.y, name, width, g.depth + 0.01);
      const content = this.contentSize(image);
      binding = { image, width, height: height ?? width * content.h / content.w, alpha, x, y, rotation, engineSize: 0, engineColor: 0xffffff, animated: false, animate: true };
      this.bindings.set(g, binding);
      g.once(Phaser.GameObjects.Events.DESTROY, () => {
        this.view?.remove(g);
        binding!.image.destroy(); binding!.engine?.destroy(); this.bindings.delete(g);
      });
    } else {
      binding.image.setTexture(this.skin.objects, name);
      const content = this.contentSize(binding.image);
      Object.assign(binding, { width, height: height ?? width * content.h / content.w, alpha, x, y, rotation });
    }
    return binding.image;
  }

  ship(g: Phaser.GameObjects.Graphics, name: string, size: number, alpha: number) {
    // Hull footprint remains close to the original diameter, including the breaker's extended nose.
    this.bind(g, name, size * (name === 'shieldBreaker' ? 2.4 : 2.2), alpha);
    const b = this.bindings.get(g)!;
    if (!b.engine) b.engine = this.scene.add.image(0, 0, this.skin.effects, 8).setBlendMode(LIGHT_BLEND);
    b.engineSize = size;
    const colors: Record<string, number> = { drone: 0x44ff88, miniDrone: 0x88ffaa, rocket: 0xff7744, shooter: 0xbb66ff, splitter: 0x55ff66, phaser: 0x55ffff, shieldBreaker: 0xff4444, carrier: 0xffaa44, siege: 0x44ddcc };
    b.engineColor = colors[name];
  }

  projectile(g: Phaser.GameObjects.Graphics, friendly: boolean, color = 0xff44aa) {
    this.bind(g, 'drone', 24, 1, 24);
    const b = this.bindings.get(g)!;
    b.animated = true;
    b.image.setTexture(this.skin.effects, 12).setOrigin(0.76, 0.5).setBlendMode(LIGHT_BLEND);
    b.image.setTint(friendly ? 0x66ffaa : color);
  }

  setThrust(g: Phaser.GameObjects.Graphics, enabled: boolean) {
    const b = this.bindings.get(g); if (b) b.animate = enabled;
  }

  burst(x: number, y: number, impact = false, size = 65) {
    const sprite = this.scene.add.image(x, y, this.skin.effects, impact ? 4 : 0).setDepth(7).setBlendMode(LIGHT_BLEND).setDisplaySize(size, size);
    this.bursts.push({ sprite, born: this.clock, start: impact ? 4 : 0, duration: impact ? 260 : 420 });
  }

  private sync() {
    for (const [g, b] of this.bindings) {
      const { image } = b;
      if (this.view && !b.animated && !g.parentContainer) {
        image.setVisible(false);
        b.engine?.setVisible(false);
        this.view.sync(g, image.frame.name, g.x+b.x, g.y+b.y, g.rotation+b.rotation,
          b.width*g.scaleX, b.height*g.scaleY, g.visible ? g.alpha*b.alpha : 0, b.animate, image.isTinted);
        continue;
      }
      // Practice-panel icons inherit their actual parent container's visibility and transform.
      if (image.parentContainer !== g.parentContainer) {
        image.parentContainer?.remove(image);
        if (g.parentContainer) g.parentContainer.add(image); else this.scene.add.existing(image);
      }
      const x = g.x + b.x, y = g.y + b.y;
      image.setPosition(this.skin.pixelArt ? Math.round(x) : x, this.skin.pixelArt ? Math.round(y) : y).setRotation(g.rotation + b.rotation);
      this.sizeImage(image, b.width * g.scaleX, b.height * g.scaleY);
      image.setAlpha(g.alpha * b.alpha).setVisible(g.visible).setDepth(g.depth + 0.01);
      if (b.animated) image.setFrame(12 + Math.floor(this.clock / 85) % 4);
      if (b.engine) {
        if (b.engine.parentContainer !== g.parentContainer) {
          b.engine.parentContainer?.remove(b.engine);
          if (g.parentContainer) g.parentContainer.add(b.engine); else this.scene.add.existing(b.engine);
        }
        const offset = b.width * 0.47 * g.scaleX;
        b.engine.setPosition(g.x - Math.cos(g.rotation) * offset, g.y - Math.sin(g.rotation) * offset)
          .setOrigin(0.85, 0.5).setRotation(g.rotation).setDisplaySize(b.engineSize * 1.6 * g.scaleX, b.engineSize * 1.1 * g.scaleY)
          .setFrame(8 + Math.floor(this.clock / 85) % 4).setTint(b.engineColor)
          .setAlpha(g.alpha * b.alpha * 0.8).setVisible(g.visible && b.animate).setDepth(g.depth - 0.01);
      }
    }
    this.view?.render(this.clock, this.scene.input.activePointer);
    this.bursts = this.bursts.filter(fx => {
      const progress = (this.clock - fx.born) / fx.duration;
      if (progress >= 1) { fx.sprite.destroy(); return false; }
      fx.sprite.setFrame(fx.start + Math.min(3, Math.floor(progress * 4)));
      fx.sprite.setAlpha(progress > 0.75 ? (1 - progress) * 4 : 1);
      return true;
    });
  }
}
