import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as shader from './shaders';
import { stacked } from './layout';
import { PLANET_R } from '../../world';

type Object3D = THREE.Object3D;
type Mesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
type Visual = { root: THREE.Group; hull: Mesh; glow?: Mesh; beam?: Mesh };
const BLUE = new THREE.Vector3(0.04, 0.73, 1);
const GOLD = new THREE.Vector3(1, 0.45, 0.08);
const formationOffsets = [
  [-0.15, -1.02, 0.6],
  [0.83, -0.91, 0.21],
  [1.19, -0.72, 0.13],
];
const engines: Record<string, number> = {
  drone: 0x77ff42,
  miniDrone: 0x50ffa0,
  shooter: 0xe966ff,
  rocket: 0xff6024,
  splitter: 0xbaff34,
  phaser: 0x38faff,
  siege: 0x33ffdc,
  carrier: 0xff8e28,
  shieldBreaker: 0xff3039,
};

function rgb(color: number) {
  return new THREE.Vector3(color >> 16, (color >> 8) & 255, color & 255).multiplyScalar(1 / 255);
}

/** A second, pointer-transparent canvas sits underneath Phaser. The orthographic
 * camera maps one world unit to one game pixel regardless of device pixel ratio. */
export class OrbitalView {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(0, 1, 1, 0, 1, 10000);
  private plane = new THREE.PlaneGeometry();
  private globe = new THREE.SphereGeometry(1, 96, 64);
  private time = { value: 0 };
  private stage = '';
  private world = new THREE.Group();
  private planet!: Mesh;
  private sun!: Mesh;
  private sky!: THREE.Mesh;
  private stars!: THREE.Points;
  private formation: THREE.Group[] = [];
  private shocks: { mesh: Mesh; start: number }[] = [];
  private targets = new Map<object, Visual>();
  private width = 0;
  private height = 0;
  private px = 0;
  private py = 0;
  private lastTime = 0;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  static async load() {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2', { alpha: false, antialias: true });
    if (!context) throw new Error('Orbital 3D needs WebGL 2');
    let timeout: number | undefined;
    try {
      const base = import.meta.env.BASE_URL + 'assets/orbital/';
      const loader = new THREE.TextureLoader();
      const assets = Promise.all([
        new GLTFLoader().loadAsync(base + 'fleet.glb'),
        loader.loadAsync(base + 'haven.webp'),
        loader.loadAsync(base + 'drift.webp'),
      ]);
      // A stalled optional download must not lock a returning player out of Classic.
      const deadline = new Promise<never>((_, reject) => {
        timeout = window.setTimeout(() => reject(new Error('3D asset load timed out')), 20000);
      });
      const [fleet, atlas, drift] = await Promise.race([assets, deadline]);
      atlas.wrapS = THREE.RepeatWrapping;
      drift.colorSpace = THREE.SRGBColorSpace;
      return new OrbitalView(context, fleet.scene, atlas, drift);
    } catch (error) {
      context.getExtension('WEBGL_lose_context')?.loseContext();
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  private constructor(
    context: WebGL2RenderingContext,
    private fleet: THREE.Group,
    private atlas: THREE.Texture,
    private drift: THREE.Texture,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas: context.canvas, context, antialias: true });
    const canvas = this.renderer.domElement;
    canvas.id = 'orbital-view';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;pointer-events:none;width:100%;height:100%';
    this.camera.position.z = 4000;
  }

  private surface(name: string, parent: Object3D) {
    const model = this.fleet.getObjectByName(name) as THREE.Mesh;
    const mesh = new THREE.Mesh(
      model.geometry,
      new THREE.ShaderMaterial({
        vertexShader: shader.paintVertex,
        fragmentShader: shader.paintFragment,
        vertexColors: true,
        uniforms: { opacity: { value: 1 } },
      }),
    );
    parent.add(mesh);
    return mesh;
  }

  private glow(parent: Object3D, fragmentShader: string, tint = BLUE) {
    const mesh = new THREE.Mesh(
      this.plane,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: shader.planeVertex,
        fragmentShader,
        uniforms: { time: this.time, tint: { value: tint }, opacity: { value: 1 }, span: { value: 1 } },
      }),
    );
    parent.add(mesh);
    return mesh;
  }

  start(stage: string, canvas: HTMLCanvasElement) {
    this.stage = stage;
    canvas.before(this.renderer.domElement);
    const menu = stage === 'MenuScene';
    this.sky = new THREE.Mesh(
      this.plane,
      new THREE.MeshBasicMaterial({
        map: this.drift,
        color: menu ? 0xffffff : 0x8895b0,
      }),
    );
    this.scene.add(this.sky);
    this.stars = this.starfield();
    this.scene.add(this.stars, this.world);
    this.planet = new THREE.Mesh(
      this.globe,
      new THREE.ShaderMaterial({
        vertexShader: shader.surfaceVertex,
        fragmentShader: shader.planetFragment,
        uniforms: { atlas: { value: this.atlas }, time: this.time, fallen: { value: stage === 'GameOverScene' } },
      }),
    );
    this.world.add(this.planet);
    const halo = this.glow(this.world, shader.haloFragment);
    halo.scale.setScalar(3.32);
    halo.position.z = -1.5;
    this.sun = this.glow(this.world, shader.flareFragment, new THREE.Vector3(1, 0.71, 0.42));
    this.sun.position.set(-0.74, 0.69, 0.15);
    this.sun.scale.set(2.4, 1.65, 1);
    if (menu || stage === 'GameOverScene') {
      for (let i = 0; i < 3; i++) {
        const ship = new THREE.Group();
        this.guardian(ship);
        this.scene.add(ship);
        this.formation.push(ship);
      }
    }
    this.width = 0;
    this.px = this.py = this.lastTime = this.time.value = 0;
  }

  private guardian(ship: THREE.Group) {
    const hull = this.surface('guardian', ship);
    for (const side of [-1, 1]) {
      const tail = this.glow(ship, shader.trailFragment);
      tail.scale.set(3.8, 1, 1);
      tail.position.set(-2.94, side * 0.297, 0);
      const flare = this.glow(ship, shader.flareFragment);
      flare.position.set(-1.05, side * 0.297, 0.09);
      flare.scale.set(1.2, 1.2, 1);
    }
    return hull;
  }

  private starfield() {
    const geo = new THREE.BufferGeometry();
    const points = new Float32Array(1800 * 3);
    for (let i = 0; i < points.length; i++) points[i] = THREE.MathUtils.seededRandom(i + 1);
    geo.setAttribute('position', new THREE.BufferAttribute(points, 3));
    return new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { time: this.time, pan: { value: new THREE.Vector2() }, pixel: { value: 1 } },
        transparent: true,
        depthWrite: false,
        vertexShader: `
        uniform float time, pixel;
        uniform vec2 pan;
        varying float lum;
        void main() {
          float speed = .08+pow(position.z,5.);
          vec2 uv = fract(position.xy + speed * (pan+time*vec2(.008,-.003)));
          gl_Position = vec4(uv*2.-1.,.48,1.);
          gl_PointSize = pixel*(.86+speed*2.6);
          lum = (.25+.77*speed)*(.83+.17*sin(time*1.8+position.x*88.));
        }`,
        fragmentShader: `
        varying float lum;
        void main() {
          float d = length(gl_PointCoord-.5);
          gl_FragColor = vec4(.79,.91,1.,lum*(1.-smoothstep(0.,.5,d)));
        }`,
      }),
    );
  }

  private createVisual(name: string): Visual {
    const root = new THREE.Group();
    this.scene.add(root);
    if (name === 'guardian') return { root, hull: this.guardian(root) };
    if (name === 'shield') {
      const hull = this.surface('emitter', root);
      const right = hull.clone();
      root.add(right);
      const beam = this.glow(root, shader.fieldFragment);
      return { root, hull, beam };
    }
    const hull = this.surface(name, root);
    const color = engines[name];
    const glow = color
      ? this.glow(root, shader.trailFragment, rgb(color))
      : this.glow(root, shader.flareFragment, name === 'itemOrb' ? GOLD : name === 'duration' ? rgb(0x49ff8a) : BLUE);
    if (color) {
      glow.position.set(-1.68, 0, 0);
      glow.scale.set(2.1, 1.65, 1);
    } else {
      glow.position.z = -0.5;
      glow.scale.setScalar(4.4);
    }
    return { root, hull, glow };
  }

  /** All pose, damage and visibility inputs come from the existing game. */
  sync(
    key: object,
    name: string,
    x: number,
    y: number,
    angle: number,
    width: number,
    height: number,
    alpha: number,
    thrust: boolean,
    charged: boolean,
  ) {
    let target = this.targets.get(key);
    if (!target) {
      target = this.createVisual(name);
      this.targets.set(key, target);
    }
    const { root, hull, beam, glow } = target;
    const t = this.time.value;
    root.visible = alpha > 0;
    root.position.set(x, this.height - y, beam ? 180 : engines[name] ? 100 : 220);
    root.rotation.z = -angle;
    if (beam) {
      const length = width - 8;
      const radius = height * 0.57;
      hull.scale.setScalar(radius);
      hull.position.x = -length / 2;
      const right = root.children[1];
      right.position.x = length / 2;
      right.scale.copy(hull.scale);
      right.rotation.z = Math.PI;
      beam.scale.set(length, height * 2.5, 1);
      beam.material.uniforms.span.value = length / (height * 2.5);
      beam.material.uniforms.tint.value = charged ? GOLD : BLUE;
      beam.material.uniforms.opacity.value = alpha;
    } else {
      root.scale.setScalar(width * 0.5);
      if (name === 'guardian') {
        root.rotation.x = 0.48 + 0.22 * Math.sin(t * 3 + angle);
        root.rotation.order = 'ZYX';
      } else if (engines[name]) {
        hull.rotation.x = 0.37 * Math.sin(t * 2.6 + angle * 2);
        hull.rotation.y = -0.13;
        glow!.visible = thrust;
        glow!.material.uniforms.opacity.value = alpha;
      } else {
        hull.rotation.y = 0.57 * Math.sin(t * 2.3);
        hull.rotation.x = 0.21 * Math.cos(t * 2.1);
      }
    }
    hull.material.transparent = alpha < 1;
    hull.material.uniforms.opacity.value = alpha;
  }

  shock(x: number, y: number, color: number, size: number) {
    const mesh = this.glow(this.scene, shader.shockFragment, rgb(color));
    mesh.material.uniforms.age = { value: 0 };
    mesh.position.set(x, this.height - y, 270);
    mesh.scale.setScalar(size);
    this.shocks.push({ mesh, start: this.time.value });
  }

  remove(key: object) {
    const obj = this.targets.get(key);
    if (!obj) return;
    this.disposeMaterials(obj.root);
    this.scene.remove(obj.root);
    this.targets.delete(key);
  }

  resize(w: number, h: number) {
    if (!w || !h || (w === this.width && h === this.height)) return;
    this.width = w;
    this.height = h;
    const ratio = Math.min(window.devicePixelRatio, 2, Math.sqrt(3500000 / (w * h)));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.right = w;
    this.camera.top = h;
    this.camera.updateProjectionMatrix();
    this.stars.frustumCulled = false;
    (this.stars.material as THREE.ShaderMaterial).uniforms.pixel.value = ratio;
    this.sky.position.set(w / 2, h / 2, -4000);
    const fit = Math.max(w / 16, h / 9);
    this.sky.scale.set(16 * fit, 9 * fit, 1);
  }

  render(clock: number, pointer: { x: number; y: number }) {
    const w = this.width,
      h = this.height;
    if (!w || !h) return;
    const menu = this.stage === 'MenuScene';
    const end = this.stage === 'GameOverScene';
    const t = this.reduced && menu ? 0 : clock * 0.001;
    const ease = this.reduced || !menu ? 0 : 1 - Math.exp(-Math.min(0.1, t - this.lastTime) * 3);
    this.lastTime = this.time.value = t;
    this.px += ((pointer.x / w - 0.5) * 2 - this.px) * ease;
    this.py += ((pointer.y / h - 0.5) * 2 - this.py) * ease;
    const portrait = stacked(w, h);
    const r = !menu && !end ? PLANET_R : portrait ? Math.min(w * 0.27, h * 0.104) : Math.min(w * 0.182, h * 0.28);
    this.world.scale.setScalar(r);
    this.world.position.set(w / 2, h / 2, 0);
    if (menu || end) {
      this.world.position.set(
        (portrait ? w * 0.5 : w * 0.722) + this.px * r * 0.032,
        (portrait ? h * 0.854 : h * 0.55) - this.py * r * 0.032 + r * 0.012 * Math.sin(t),
        0,
      );
    }
    this.planet.rotation.set(0.1, 0.4 + t * 0.051, 0.22, 'ZXY');
    this.sun.scale.x = 2.35 + 0.18 * Math.sin(t * 1.4);
    (this.stars.material as THREE.ShaderMaterial).uniforms.pan.value.set(this.px * 0.021, -this.py * 0.021);
    this.formation.forEach((ship, i) => {
      const offset = formationOffsets[i];
      const motion = Math.sin(t * 1.3 + i);
      ship.scale.setScalar(offset[2] * r);
      ship.position.set(
        this.world.position.x + r * (offset[0] + this.px * 0.085 + 0.031 * motion),
        this.world.position.y + r * (offset[1] - this.py * 0.085 + 0.055 * Math.sin(t * 0.92 + i)),
        r * (2.55 - i * 0.5),
      );
      ship.rotation.set(0.72 + 0.17 * motion, -0.38 - 0.09 * Math.sin(0.7 * t), Math.PI - 0.31 + 0.048 * motion, 'ZYX');
    });
    for (let i = this.shocks.length - 1; i >= 0; i--) {
      const { mesh, start } = this.shocks[i];
      const age = (t - start) / 0.46;
      if (age < 1) mesh.material.uniforms.age.value = age;
      else {
        this.scene.remove(mesh);
        mesh.material.dispose();
        this.shocks.splice(i, 1);
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  private disposeMaterials(group: Object3D) {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) obj.material.dispose();
    });
  }

  stop() {
    this.disposeMaterials(this.scene);
    this.stars.geometry.dispose();
    this.shocks = [];
    this.targets.clear();
    this.formation = [];
    this.world.clear();
    this.scene.clear();
    this.renderer.domElement.remove();
  }

  dispose() {
    this.plane.dispose();
    this.globe.dispose();
    this.atlas.dispose();
    this.drift.dispose();
    this.fleet.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        obj.material.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
