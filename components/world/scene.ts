import {
  ACESFilmicToneMapping, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry,
  DirectionalLight, Fog, HalfFloatType, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Quaternion, Scene, SphereGeometry, SpotLight, Sprite, SpriteMaterial,
  SRGBColorSpace, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, type Material, type Object3D,
} from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { behind, clearShot, FIRST_SHOT, type Course } from '@/engine/track';

export type View = 'orbit' | 'chase' | 'seat';
export interface Insets { left: number; right: number; top: number; bottom: number }
export interface Tag { name: string; value: string; color: string }

const BG = '#07090c';
const AMBER = '#ff9a2e';
const UP = new Vector3(0, 1, 0);
const BALL = 0.74;
const GRAVITY = 26;
const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b);

/** Keeps highlights below the bloom threshold, so only the light strip glows and metal stays metal. */
function solid<T extends MeshStandardMaterial>(m: T): T {
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(0.94));');
  };
  return m;
}

interface Spot { pos: Vector3; dir: Vector3; side: Vector3; up: Vector3 }

/** A steel ball on a machined track, in a dark studio. */
export class TrackScene {
  private renderer: WebGLRenderer;
  private composer: EffectComposer; private bloom?: UnrealBloomPass;
  private scene = new Scene();
  private camera = new PerspectiveCamera(32, 1, 0.1, 900);
  private samples: Spot[] = [];
  private length: number[] = [];
  private sub: number;
  private reach: number;

  private ball!: Mesh;
  private glow = new PointLight(AMBER, 26, 14, 1.8);
  private strip!: Mesh; private stripStep = 0;
  private tag!: { sprite: Sprite; ctx: CanvasRenderingContext2D; tex: CanvasTexture; text: string };
  private signs: { sprite: Sprite; at: number }[] = [];

  private p = 0; private speed = 0; private target = 0;
  private loose: { pos: Vector3; v: Vector3 } | null = null;
  private view: View = 'orbit';
  private ahead = true;
  private insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  private turn = 0; private tilt = 0.4; private near = 1;
  private shot = FIRST_SHOT; private swing = { ...FIRST_SHOT }; private aimed = -1;
  private eye = new Vector3(); private look = new Vector3(); private snap = true;
  private clock = 0; private last = 0; private raf = 0; private visible = true;
  private calm = 0; private settled = false;
  private quality = 0; private slow = 0;
  private mirror?: Object3D; private ground!: MeshStandardMaterial;
  private key = new DirectionalLight('#eaf0ff', 0.9);
  private size = new Vector2();
  private ro: ResizeObserver; private io: IntersectionObserver;
  private mono: string;

  constructor(private canvas: HTMLCanvasElement, private course: Course, private opts: { broken: boolean; calls: { step: number; text: string }[]; still: boolean; light: boolean; drawn?: () => void }) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, opts.light ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.mono = getComputedStyle(document.documentElement).getPropertyValue('--font-mono') || 'monospace';
    this.sub = course.points.length > 400 ? 6 : 12;
    this.reach = course.radius + 4;
    this.scene.background = new Color(BG);
    this.scene.fog = new Fog(BG, 1, 100);

    this.studio();
    this.measure();
    this.track();
    this.floor();
    this.rolling();
    this.writing();

    this.composer = new EffectComposer(this.renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (!opts.light) this.composer.addPass(this.bloom = new UnrealBloomPass(new Vector2(256, 256), 0.36, 0.5, 1));
    this.composer.addPass(new OutputPass());

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.play(); });
    this.io.observe(canvas);
    document.addEventListener('visibilitychange', this.play);
    // Without a graphics card, every pixel is worked out by the processor.
    const gl = this.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    if (info && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))) this.simplify(3);
    this.resize();
    this.play();
  }

  // ---- What the page tells the scene ----

  goTo(step: number, jump = false) {
    this.target = step; this.wake();
    if (step < this.course.steps - 1) this.loose = null;
    if (jump || this.opts.still) { this.p = step; this.speed = 0; }
  }
  setView(v: View) { this.view = v; if (this.opts.still) this.snap = true; this.wake(); }
  /** Labels on calls that haven't happened yet. Off during the quiz, because they hold answers. */
  setAhead(on: boolean) { this.ahead = on; this.wake(); }
  setInsets(i: Insets) { this.insets = i; this.resize(); }
  drag(dx: number, dy: number) {
    this.turn -= dx * 0.006;
    this.tilt = clamp(this.tilt + dy * 0.004, 0.1, 1.4);
    this.wake();
  }
  /** The variable that changed most recently, shown beside the ball. */
  setTag(t: Tag | null) {
    const text = t ? `${t.name}\n${t.value}` : '';
    if (text === this.tag.text) return;
    this.tag.text = text;
    if (t) this.pill(this.tag.ctx, [[t.name, t.color, 600], [t.value.length > 18 ? `${t.value.slice(0, 17)}…` : t.value, '#eef1f5', 500]]);
    this.tag.tex.needsUpdate = true;
    this.wake();
  }
  /** Draws one frame from a chosen angle. Used by scripts/stills to make the example pictures. */
  snapshot(step: number, turn: number, tilt: number, near: number): string {
    Object.assign(this, { turn, tilt, near });
    this.goTo(step, true); this.snap = true; this.tag.sprite.visible = false;
    this.advance(0.016);
    this.composer.render();
    return this.canvas.toDataURL('image/webp', 0.9);
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect(); this.io.disconnect();
    document.removeEventListener('visibilitychange', this.play);
    this.scene.traverse(o => {
      const m = o as Mesh;
      m.geometry?.dispose();
      for (const mat of ([] as Material[]).concat(m.material ?? [])) { (mat as SpriteMaterial).map?.dispose(); mat.dispose(); }
    });
    this.scene.environment?.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }

  // ---- Building ----

  private add<T extends Object3D>(o: T, shadows = true): T {
    o.castShadow = o.receiveShadow = shadows;
    this.scene.add(o);
    return o;
  }

  /** Metal only looks like metal when it has something to reflect: here, softboxes in a black room. */
  private studio() {
    const room = new Scene();
    const box = (w: number, h: number, x: number, y: number, z: number, power: number, color = '#ffffff') => {
      const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: 2 }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0);
      room.add(m);
    };
    room.background = new Color('#20252e');
    box(8, 4, 0, 10, -2, 1.5);
    box(1.6, 12, -10, 3, 3, 1.7, '#dfe9ff');
    box(1.4, 12, 10, 4, -4, 1.3, '#ffe3bd');
    box(14, 1.2, 0, 2, -11, 1, '#cfdcf5');
    box(10, 1.2, 3, 2, 11, 1.1, '#ffd9a8');
    const pmrem = new PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(room, 0.015).texture;
    this.scene.environmentIntensity = 1.5;
    pmrem.dispose();

    const r = this.reach;
    const { key } = this;
    key.position.set(-r * 0.6, r * 1.6, r * 0.5);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(this.opts.light ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -r * 1.2, right: r * 1.2, top: r * 1.2, bottom: -r * 1.2, near: 1, far: r * 4 });
    key.shadow.normalBias = 0.05; key.shadow.radius = 5;
    const pool = new SpotLight('#dbe6ff', 2.2, 0, 0.55, 1, 0);
    pool.position.set(r * 0.3, r * 2.6, -r * 0.4);
    this.scene.add(key, pool, pool.target, this.glow);
  }

  /** Samples the curve, and works out which way is up at every point, leaning into bends. */
  private measure() {
    const curve = new CatmullRomCurve3(this.course.points.map(p => new Vector3(...p)), false, 'centripetal');
    const n = (this.course.points.length - 1) * this.sub;
    const pts = Array.from({ length: n + 1 }, (_, i) => curve.getPoint(i / n));
    let run = 0;
    pts.forEach((pos, i) => {
      const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, n)];
      const dir = b.clone().sub(a).normalize();
      const side = dir.clone().cross(UP).normalize();
      const up = side.clone().cross(dir);
      const far = pts[Math.min(i + 7, n)].clone().sub(pos).normalize(), near = pos.clone().sub(pts[Math.max(i - 7, 0)]).normalize();
      const lean = clamp(far.sub(near).dot(side) * 0.9, -0.45, 0.45);
      const u = up.clone().multiplyScalar(Math.cos(lean)).addScaledVector(side, Math.sin(lean));
      if (i) run += pos.distanceTo(pts[i - 1]);
      this.length.push(run);
      this.samples.push({ pos, dir, up: u, side: dir.clone().cross(u).normalize() });
    });
  }
  /** Where the track is at a step (steps can be fractions). */
  private spot(step: number): Spot {
    const x = clamp((step + this.course.lead) * this.sub, 0, this.samples.length - 1);
    const i = Math.min(Math.floor(x), this.samples.length - 2), f = x - i;
    const a = this.samples[i], b = this.samples[i + 1];
    const mix = (k: keyof Spot) => a[k].clone().lerp(b[k], f);
    return { pos: mix('pos'), dir: mix('dir').normalize(), side: mix('side').normalize(), up: mix('up').normalize() };
  }

  /** A round bar that follows the track, offset sideways and up. */
  private bar(side: number, up: number, radius: number, material: Material, around = 10) {
    const pos: number[] = [], norm: number[] = [], index: number[] = [];
    this.samples.forEach((s, i) => {
      for (let j = 0; j < around; j++) {
        const a = (j / around) * Math.PI * 2;
        const n = s.side.clone().multiplyScalar(Math.cos(a)).addScaledVector(s.up, Math.sin(a));
        const q = s.pos.clone().addScaledVector(s.side, side).addScaledVector(s.up, up).addScaledVector(n, radius);
        pos.push(q.x, q.y, q.z); norm.push(n.x, n.y, n.z);
        if (i < this.samples.length - 1) {
          const a0 = i * around + j, a1 = i * around + ((j + 1) % around);
          index.push(a0, a0 + around, a1, a1, a0 + around, a1 + around);
        }
      }
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(norm), 3));
    g.setIndex(index);
    this.stripStep = around * 6;
    return new Mesh(g, material);
  }

  private track() {
    const { course, sub, samples } = this;
    const end = samples.length - 1;
    const steel = solid(new MeshPhysicalMaterial({ color: '#d5dae2', metalness: 1, roughness: 0.2, clearcoat: 0.4, clearcoatRoughness: 0.2, side: 2 }));
    const dark = solid(new MeshStandardMaterial({ color: '#59616e', metalness: 0.9, roughness: 0.42, side: 2 }));
    this.add(this.bar(-0.6, 0, 0.14, steel));
    this.add(this.bar(0.6, 0, 0.14, steel));
    this.add(this.bar(0, -0.5, 0.21, dark));
    this.strip = this.add(this.bar(0, -0.08, 0.06, new MeshBasicMaterial({ color: new Color(AMBER).multiplyScalar(3.4), side: 2 }), 6), false);

    // Brackets holding the rails, evenly spaced along the length.
    const at: Spot[] = [];
    for (let d = 0.4, i = 0; d < this.length[end]; d += 1.5) { while (this.length[i] < d) i++; at.push(samples[i]); }
    const m = new Matrix4();
    const brackets = new InstancedMesh(new BoxGeometry(1.32, 0.1, 0.24), dark, at.length);
    at.forEach((s, i) => brackets.setMatrixAt(i, m.makeBasis(s.side, s.up, s.dir.clone().negate()).setPosition(s.pos.clone().addScaledVector(s.up, -0.17))));
    this.add(brackets);

    // Slim posts down to round feet.
    const every = Math.max(1, Math.ceil(course.points.length / 240));
    const spots = course.points.map((_, i) => samples[Math.min(i * sub, end)]).filter((_, i) => i % every === 0);
    const posts = new InstancedMesh(new CylinderGeometry(0.095, 0.095, 1, 14), steel, spots.length);
    const feet = new InstancedMesh(new CylinderGeometry(0.34, 0.38, 0.1, 28), dark, spots.length);
    const collars = new InstancedMesh(new CylinderGeometry(0.15, 0.15, 0.34, 16), dark, spots.length);
    const q = new Quaternion();
    spots.forEach((s, i) => {
      const top = s.pos.clone().addScaledVector(s.up, -0.5);
      posts.setMatrixAt(i, m.compose(new Vector3(top.x, top.y / 2, top.z), q, new Vector3(1, top.y, 1)));
      feet.setMatrixAt(i, m.makeTranslation(top.x, 0.05, top.z));
      collars.setMatrixAt(i, m.makeTranslation(top.x, top.y - 0.12, top.z));
    });
    for (const mesh of [posts, feet, collars]) this.add(mesh);
  }

  private floor() {
    const R = this.reach * 4;
    if (!this.opts.light) {
      const mirror = new Reflector(new CircleGeometry(R, 64), { textureWidth: 1024, textureHeight: 1024, color: 0x9aa3b0, clipBias: 0.002 });
      mirror.rotation.x = -Math.PI / 2;
      this.scene.add(mirror);
      this.mirror = mirror;
    }
    this.ground = solid(new MeshStandardMaterial({ color: '#171b22', metalness: 0.3, roughness: 0.45, transparent: !this.opts.light, opacity: this.opts.light ? 1 : 0.8, envMapIntensity: 0.18 }));
    const top = new Mesh(new CircleGeometry(R, 96), this.ground);
    top.rotation.x = -Math.PI / 2; top.position.y = 0.01;
    top.receiveShadow = true;
    this.scene.add(top);
  }

  private rolling() {
    this.ball = this.add(new Mesh(new SphereGeometry(BALL, 64, 48), solid(new MeshPhysicalMaterial({ color: '#f4f6fa', metalness: 1, roughness: 0.04, envMapIntensity: 1.2 }))));
  }

  private pill(c: CanvasRenderingContext2D, parts: [string, string, number][]) {
    const W = c.canvas.width, H = c.canvas.height;
    c.clearRect(0, 0, W, H);
    const width = parts.map(([t, , w]) => { c.font = `${w} 44px ${this.mono}`; return c.measureText(t).width; });
    const total = Math.min(width.reduce((a, b) => a + b, 0) + (parts.length - 1) * 26 + 64, W - 6);
    let x = (W - total) / 2;
    c.beginPath(); c.roundRect(x, 14, total, H - 28, 26);
    c.fillStyle = 'rgba(14,17,22,.9)'; c.fill();
    c.lineWidth = 2.5; c.strokeStyle = 'rgba(255,255,255,.24)'; c.stroke();
    c.textBaseline = 'middle'; x += 32;
    parts.forEach(([t, color, w], i) => { c.font = `${w} 44px ${this.mono}`; c.fillStyle = color; c.fillText(t, x, H / 2 + 2); x += width[i] + 26; });
  }
  private label(depthTest: boolean) {
    const el = document.createElement('canvas'); el.width = 720; el.height = 108;
    const tex = new CanvasTexture(el); tex.colorSpace = SRGBColorSpace;
    const sprite = new Sprite(new SpriteMaterial({ map: tex, transparent: true, depthTest, depthWrite: false, sizeAttenuation: false, fog: false, toneMapped: false }));
    sprite.renderOrder = 5;
    this.scene.add(sprite);
    return { sprite, ctx: el.getContext('2d')!, tex };
  }
  private writing() {
    this.tag = { ...this.label(false), text: '' };
    this.tag.sprite.renderOrder = 9;
    for (const c of this.opts.calls.slice(0, 40)) {
      const { sprite, ctx } = this.label(true);
      this.pill(ctx, [[c.text.length > 24 ? `${c.text.slice(0, 23)}…` : c.text, '#ffc67d', 500]]);
      const s = this.spot(c.step);
      sprite.position.copy(s.pos).addScaledVector(UP, 2.2);
      this.signs.push({ sprite, at: c.step });
    }
  }

  // ---- Every frame ----

  private frame = (now: number) => {
    this.raf = 0;
    if (!this.visible || document.hidden) { this.last = 0; return; }
    // After a rest there is no last frame to measure from.
    const gap = this.last ? now - this.last : 16;
    const dt = Math.min(gap / 1000, 0.25);
    this.last = now;
    // Slow frames move in several small steps, so the ball keeps up and never jumps through the floor.
    for (let left = dt; left > 0; left -= 0.05) this.advance(Math.min(left, 0.05));
    this.composer.render();
    this.opts.drawn?.(); this.opts.drawn = undefined;
    this.pace(gap);
    // Once the ball and camera are at rest, stop drawing until something changes. It saves a phone's battery.
    const resting = this.settled && Math.abs(this.p - this.target) < 0.002 && !(this.loose && !this.opts.still) && (this.view !== 'orbit' || this.opts.still);
    this.calm = resting ? this.calm + dt : 0;
    if (this.calm < 0.2) this.play(); else this.last = 0;
  };
  private wake() { this.calm = 0; this.play(); }

  /** Lowers the detail one level at a time if this device can't keep up. */
  private pace(gap: number) {
    // One long gap can be the page doing something else, but three in a row mean drawing is slow.
    // The lowest level looks soft, so a phone saving battery at 30 frames a second never gets it.
    this.slow = clamp(this.slow + (gap > 250 ? 15 : gap > 100 ? 5 : gap > 30 && this.quality < 2 ? 1 : -1), 0, 45);
    if (this.slow === 45 && this.quality < 3) this.simplify(this.quality + 1);
  }
  private simplify(level: number) {
    this.slow = 0; this.quality = level;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, [2, 1.25, 1, 0.6][level]));
    if (this.mirror?.visible) { this.mirror.visible = false; this.ground.transparent = false; this.ground.opacity = 1; this.ground.needsUpdate = true; }
    if (level >= 2) this.key.castShadow = false;
    if (level === 3) {
      if (this.bloom) this.bloom.enabled = false;
      this.composer.renderTarget1.samples = this.composer.renderTarget2.samples = 0;
    }
    this.resize();
  }

  private advance(dt: number) {
    this.clock += dt;

    // A spring towards the current step, so stepping through code still rolls smoothly.
    const w = 2 / 0.4, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const off = this.p - this.target, tmp = (this.speed + w * off) * dt;
    this.speed = (this.speed - w * tmp) * e;
    this.p = this.target + (off + tmp) * e;

    const s = this.spot(this.p);
    const pos = s.pos.clone().addScaledVector(s.up, 0.645);

    // After a crash there is no track left, so the ball drops, bounces and rolls away.
    if (this.opts.broken && this.target >= this.course.steps - 1 && this.p > this.course.steps - 1.3) {
      this.loose ??= { pos: pos.clone(), v: s.dir.clone().multiplyScalar(7).addScaledVector(UP, 1.5) };
      const b = this.loose;
      if (this.opts.still) b.pos.y = BALL;
      else {
        b.v.y -= GRAVITY * dt;
        b.pos.addScaledVector(b.v, dt);
        if (b.pos.y < BALL) { b.pos.y = BALL; b.v.y = Math.abs(b.v.y) > 1.2 ? -b.v.y * 0.46 : 0; b.v.x *= 0.82; b.v.z *= 0.82; }
        if (b.pos.y <= BALL + 0.01) { b.v.x *= 1 - dt * 1.4; b.v.z *= 1 - dt * 1.4; }
      }
      pos.copy(b.pos);
    }
    this.ball.position.copy(pos);
    this.glow.position.copy(pos).addScaledVector(UP, this.loose ? 1.6 : -1.1);
    this.glow.color.set(this.loose ? '#ff4a35' : AMBER);

    const lit = clamp(Math.floor((this.p + this.course.lead) * this.sub), 0, this.samples.length - 1);
    this.strip.geometry.setDrawRange(0, lit * this.stripStep);

    this.moveCamera(pos, s, dt);

    // Labels keep the same size on screen whatever the distance.
    const px = (2 * Math.tan((this.camera.fov * Math.PI) / 360)) / Math.max(this.size.y, 1);
    this.tag.sprite.visible = !!this.tag.text && !this.loose;
    this.tag.sprite.scale.set(720 * 0.34 * px, 108 * 0.34 * px, 1);
    this.tag.sprite.position.copy(pos).addScaledVector(this.camera.up, this.view === 'orbit' ? 2.4 : 1.35);
    for (const { sprite, at } of this.signs) {
      const gap = at - this.p;
      sprite.visible = this.ahead && this.view !== 'orbit' && gap > 1.5 && gap < 26;
      sprite.scale.set(720 * 0.3 * px, 108 * 0.3 * px, 1);
    }
  }

  /** Finds an angle where no other part of the track hides the ball. */
  private aim() {
    this.aimed = this.target;
    const path = [0, 1, 2, 3].map(i => { const s = this.spot(this.target + i); return { ball: s.pos.clone().addScaledVector(s.up, 0.645).toArray(), dir: s.dir.toArray() }; });
    this.shot = clearShot(this.samples.map(s => s.pos.toArray()), path, this.shot);
  }

  private moveCamera(pos: Vector3, s: Spot, dt: number) {
    const eye = new Vector3(), look = new Vector3(), up = UP.clone();
    const { left, right, top, bottom } = this.insets;
    const still = this.opts.still;
    let fov = 32, rate = 2.6;
    if (this.view === 'orbit') {
      const freeH = Math.max(this.size.y - top - bottom, 1), free = Math.max(this.size.x - left - right, 1) / freeH;
      const d = (this.reach / Math.tan((fov * Math.PI) / 360) / Math.min(1, free * 0.95)) * (this.size.y / freeH) * 0.98 * this.near;
      const a = this.turn + 0.7 + (still ? 0 : this.clock * 0.05);
      look.set(0, this.course.top * 0.32, 0);
      eye.set(Math.cos(a) * Math.cos(this.tilt) * d, look.y + Math.sin(this.tilt) * d, Math.sin(a) * Math.cos(this.tilt) * d);
    } else if (this.view === 'chase') {
      if (this.aimed !== this.target) this.aim();
      const ease = this.snap ? 1 : 1 - Math.exp(-dt * 2.4);
      this.swing.turn += (this.shot.turn - this.swing.turn) * ease;
      this.swing.lift += (this.shot.lift - this.swing.lift) * ease;
      eye.set(...behind(pos.toArray(), s.dir.toArray(), { turn: this.swing.turn + this.turn, lift: this.swing.lift + (this.tilt - 0.4) * 8 }));
      look.copy(pos).addScaledVector(s.dir, 1.5);
      fov = 40; rate = 3;
    } else {
      eye.copy(pos).addScaledVector(s.up, 1.5).addScaledVector(s.dir, -4.2);
      look.copy(this.loose ? pos : this.spot(this.p + 2).pos).addScaledVector(s.up, 0.6);
      up.copy(s.up); fov = 62; rate = 8;
      if (this.loose) eye.copy(this.eye);
    }
    eye.y = Math.max(eye.y, 1);
    const k = this.snap ? 1 : 1 - Math.exp(-dt * rate);
    this.eye.lerp(eye, k); this.look.lerp(look, k);
    this.camera.up.lerp(up, k).normalize();
    this.camera.fov += (fov - this.camera.fov) * k;
    this.camera.position.copy(this.eye);
    this.camera.lookAt(this.look);
    this.camera.updateProjectionMatrix();
    this.settled = this.eye.distanceTo(eye) < 0.004 && this.look.distanceTo(look) < 0.004;
    this.snap = false;

    const away = Math.hypot(this.eye.x, this.eye.y, this.eye.z);
    const fog = this.scene.fog as Fog;
    fog.near = away + this.reach * 0.1; fog.far = away + this.reach * 2.4;
  }

  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.size.set(w, h);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    const { left, right, top, bottom } = this.insets;
    this.camera.setViewOffset(w, h, -(left - right) / 2, -(top - bottom) / 2, w, h);
    this.wake();
  }

  private play = () => {
    if (!this.raf && this.visible && !document.hidden) this.raf = requestAnimationFrame(this.frame);
  };
}
