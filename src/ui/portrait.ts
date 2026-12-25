// Portraits of real animals, drawn from their genes: a plain photograph, a newspaper engraving, a notebook watercolour, or bone.
import * as THREE from 'three';
import { CreatureMesh } from '../render/creature.ts';
import { oklch } from '../render/palette.ts';
import { G } from '../contracts/index.ts';
import { fromB64 } from '../sim/math.ts';
export type Style = 'photo' | 'ink' | 'note' | 'bone' | 'night';
let R: THREE.WebGLRenderer | null = null,
  S: THREE.Scene,
  cam: THREE.PerspectiveCamera,
  sun: THREE.DirectionalLight,
  fill: THREE.HemisphereLight,
  floor: THREE.Mesh;
const U = { uT: { value: 0 }, uGl: { value: 0 }, uCut: { value: new THREE.Vector4() } };
const cache = new Map<string, HTMLCanvasElement>(),
  queue: (() => void)[] = [];
let busy = false,
  last = 0;
function init() {
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.toneMapping = THREE.ACESFilmicToneMapping;
  R.shadowMap.enabled = true;
  S = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(22, 1, 0.1, 80);
  sun = new THREE.DirectionalLight('#fff0dc', 3.2);
  sun.position.set(-2.2, 7, 3.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  fill = new THREE.HemisphereLight('#dfe6f2', '#6b5a48', 1.35);
  floor = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.ShadowMaterial({ opacity: 0.34 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  S.add(sun, fill, floor);
}
export function frame(c: CreatureMesh, cam: THREE.PerspectiveCamera, turn = 0, aspect = 1) {
  const b = c.body,
    r = Math.max((b.length * 0.55) / Math.min(1.25, aspect), b.height * 0.62),
    x = (2 * b.head[0] - b.length) * 0.175,
    a = 0.52 + turn;
  cam.position.set(x + Math.sin(a) * r * 5.5, b.height * 0.5 + r * 1.25, Math.cos(a) * r * 5.5);
  cam.lookAt(x, b.height * 0.46, 0);
}
/** the animal in the middle of its picture, whatever its shape; the shadow does not count */
function centre(src: HTMLCanvasElement, x: CanvasRenderingContext2D, w: number, h: number) {
  const t = document.createElement('canvas'),
    W = (t.width = Math.min(160, w)),
    H = (t.height = Math.max(1, Math.round((W * h) / w))),
    q = t.getContext('2d', { willReadFrequently: true })!;
  q.drawImage(src, 0, 0, W, H);
  const d = q.getImageData(0, 0, W, H).data;
  let x0 = W,
    x1 = 0,
    y0 = H,
    y1 = 0;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++)
      if (d[(j * W + i) * 4 + 3] > 200) {
        if (i < x0) x0 = i;
        if (i > x1) x1 = i;
        if (j < y0) y0 = j;
        if (j > y1) y1 = j;
      }
  if (x1 <= x0 || y1 <= y0) {
    x.drawImage(src, 0, 0, w, h);
    return;
  }
  const k = Math.min(1.5, (0.86 * W) / (x1 - x0 + 1), (0.84 * H) / (y1 - y0 + 1)),
    cx = ((x0 + x1 + 1) / 2 / W) * w,
    cy = ((y0 + y1 + 1) / 2 / H) * h;
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, w / 2 - cx * k, h / 2 - cy * k, w * k, h * k);
}
/** shadows fade out before the edge of the picture instead of being cut off by it */
function soften(x: CanvasRenderingContext2D, w: number, h: number) {
  x.save();
  x.globalCompositeOperation = 'destination-in';
  const e = 0.07;
  let g = x.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#0000');
  g.addColorStop(e, '#000');
  g.addColorStop(1 - e, '#000');
  g.addColorStop(1, '#0000');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  g = x.createLinearGradient(0, h * (1 - e), 0, h);
  g.addColorStop(0, '#000');
  g.addColorStop(1, '#0000');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.restore();
}
/** renders now; prefer draw() */
function shoot(g: Uint8Array, w: number, hh: number, style: Style, juv: number): HTMLCanvasElement {
  if (!R) init();
  const r = R!,
    k = style === 'photo' || style === 'night' ? 1 : 1;
  r.setPixelRatio(1);
  r.setSize(w * k, hh * k, false);
  cam.aspect = w / hh;
  const night = style === 'night';
  sun.intensity = night ? 0.3 : 3.2;
  fill.intensity = night ? 0.45 : 1.35;
  U.uGl.value = night ? 1.6 : 0;
  floor.visible = style !== 'bone';
  const q = g.slice();
  if (style === 'bone') {
    q[G.sat] = 20;
    q[G.light] = 225;
    q[G.pattern] = 0;
    q[G.patContrast] = 0;
    q[G.fur] = 0;
    q[G.glow] = 0;
  }
  if (style === 'ink') {
    q[G.light] = 90 + q[G.light] * 0.6;
  }
  const c = new CreatureMesh(q, 1, U, w > 200 ? 'high' : 'mid', { cut: false, phys: false });
  c.paint(0, q);
  c.pose(0, 0.9, 0.35, 0, juv, q[G.glide] > 170 ? 0.7 : 0, 0, 0, 0.4);
  c.mesh.setMatrixAt(0, new THREE.Matrix4());
  c.flush(1);
  S.add(c.mesh);
  frame(c, cam, 0, w / hh);
  cam.updateProjectionMatrix();
  r.setClearColor(0, 0);
  r.render(S, cam);
  S.remove(c.mesh);
  c.dispose();
  const o = document.createElement('canvas');
  o.width = w;
  o.height = hh;
  const x = o.getContext('2d', { willReadFrequently: style === 'ink' || style === 'note' || style === 'bone' })!;
  centre(r.domElement, x, w, hh);
  if (style === 'ink') engrave(x, w, hh);
  else if (style === 'note') wash(x, w, hh);
  else if (style === 'bone') bone(x, w, hh);
  if (style !== 'bone') soften(x, w, hh);
  return o;
}
const lum = (d: Uint8ClampedArray, n: number) => {
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = d[i * 4 + 3] < 30 ? 2 : (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
  return L;
};
/** cut lines that swell in the shadows, the way a wood engraver works */
function engrave(x: CanvasRenderingContext2D, w: number, h: number) {
  const I = x.getImageData(0, 0, w, h),
    d = I.data,
    n = w * h,
    L = lum(d, n),
    A = new Float32Array(n);
  for (let i = 0; i < n; i++) A[i] = d[i * 4 + 3] / 255;
  const p = Math.max(3.1, w / 95);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i,
        l = Math.min(1, L[k]),
        solid = A[k] > 0.6 && L[k] < 1.5;
      const gx = i > 1 && i < w - 2 ? Math.min(1.2, L[k + 2]) - Math.min(1.2, L[k - 2]) : 0,
        gy = j > 1 && j < h - 2 ? Math.min(1.2, L[k + 2 * w]) - Math.min(1.2, L[k - 2 * w]) : 0,
        ax = i > 0 && i < w - 1 && j > 0 && j < h - 1 ? Math.abs(A[k + 1] - A[k - 1]) + Math.abs(A[k + w] - A[k - w]) : 0;
      let ink = 0;
      if (solid) {
        const u = (i * 0.5 + j * 0.86 + 2.4 * Math.sin(i * 0.035 + l * 3)) / p,
          t = Math.abs(u - Math.floor(u) - 0.5) * 2,
          dark = Math.max(0, 1 - l * 1.18);
        if (t < dark * 1.02) ink = 1;
        if (dark > 0.62) {
          const v = (i * 0.86 - j * 0.5) / p,
            s = Math.abs(v - Math.floor(v) - 0.5) * 2;
          if (s < (dark - 0.62) * 1.9) ink = 1;
        }
        if (Math.hypot(gx, gy) > 0.34) ink = Math.max(ink, 0.92);
        if (l < 0.09) ink = 1;
      } else if (A[k] > 0.05) {
        const t = (j / p) % 1;
        ink = t < A[k] * 1.5 ? 0.8 : 0;
      }
      if (ax > 0.5 && L[k] < 1.9) ink = 1;
      d[k * 4] = 34;
      d[k * 4 + 1] = 28;
      d[k * 4 + 2] = 24;
      d[k * 4 + 3] = ink * 255;
    }
  x.putImageData(I, 0, 0);
}
/** watercolour over pencil */
function wash(x: CanvasRenderingContext2D, w: number, h: number) {
  const I = x.getImageData(0, 0, w, h),
    d = I.data,
    n = w * h,
    L = lum(d, n),
    A = new Float32Array(n),
    o = new Uint8ClampedArray(d);
  for (let i = 0; i < n; i++) A[i] = d[i * 4 + 3] / 255;
  for (let j = 1; j < h - 1; j++)
    for (let i = 1; i < w - 1; i++) {
      const k = j * w + i,
        wob = Math.round(Math.sin(j * 0.21) * 1.1 + Math.sin(j * 0.057 + 2) * 1.2),
        s = Math.min(n - 1, Math.max(0, k + wob));
      let e = (Math.abs(A[s + 1] - A[s - 1]) + Math.abs(A[s + w] - A[s - w])) * 0.9;
      if (A[s] > 0.8 && L[s] < 1.5) e += Math.max(0, Math.abs(L[s + 1] - L[s - 1]) + Math.abs(L[s + w] - L[s - w]) - 0.16) * 1.6;
      e = Math.min(1, e);
      const g = 0.94 + 0.12 * Math.sin(i * 1.7 + j * 2.3) * Math.sin(i * 0.31 - j * 0.27),
        a = A[k] * 0.78 * g,
        m = k * 4;
      const r0 = Math.min(255, o[m] * 0.8 + 62),
        g0 = Math.min(255, o[m + 1] * 0.8 + 60),
        b0 = Math.min(255, o[m + 2] * 0.8 + 52);
      d[m] = r0 * (1 - e) + 58 * e;
      d[m + 1] = g0 * (1 - e) + 42 * e;
      d[m + 2] = b0 * (1 - e) + 36 * e;
      d[m + 3] = Math.max(a, e * 0.9) * 255;
    }
  x.putImageData(I, 0, 0);
}
function bone(x: CanvasRenderingContext2D, w: number, h: number) {
  const I = x.getImageData(0, 0, w, h),
    d = I.data;
  for (let i = 0; i < w * h; i++) {
    const l = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765,
      c = oklch(0.42 + 0.42 * l, 0.045, 75);
    for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.pow(c[k], 1 / 2.2) * 255;
  }
  x.putImageData(I, 0, 0);
}
const step = () => {
  const f = queue.shift();
  if (!f) {
    busy = false;
    return;
  }
  f();
  setTimeout(step, 8);
};
/** a canvas now, its picture as soon as there is time for it */
export function draw(
  genome: string | Uint8Array,
  w: number,
  h: number,
  style: Style = 'photo',
  o: { juv?: number; label?: string } = {},
): HTMLCanvasElement {
  const g = typeof genome === 'string' ? fromB64(genome) : genome,
    c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.className = 'portrait ' + style;
  if (o.label) {
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', o.label);
  }
  const key = style + w + 'x' + h + (o.juv ?? 0) + String.fromCharCode(...g.subarray(0, 40));
  const show = (p: HTMLCanvasElement) => {
    c.getContext('2d')!.drawImage(p, 0, 0);
    c.classList.add('ready');
  };
  const hit = cache.get(key);
  if (hit) {
    show(hit);
    return c;
  }
  queue.push(() => {
    let p = cache.get(key);
    if (!p) {
      try {
        p = shoot(g, w, h, style, o.juv ?? 0);
      } catch {
        return;
      }
      cache.set(key, p);
      if (cache.size > 160) cache.delete(cache.keys().next().value!);
    }
    show(p);
  });
  if (!busy) {
    busy = true;
    setTimeout(step, performance.now() - last > 500 ? 0 : 8);
    last = performance.now();
  }
  return c;
}
export const idle = () => !queue.length && !busy;
/** a specimen that can be turned with a thumb */
export class Turntable {
  el = document.createElement('canvas');
  private r: THREE.WebGLRenderer;
  private s = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(22, 1, 0.1, 80);
  private c: CreatureMesh;
  private u = { uT: { value: 0 }, uGl: { value: 0 }, uCut: { value: new THREE.Vector4() } };
  turn = 0;
  spin = 0.25;
  on = true;
  private t0 = 0;
  private w: number;
  private h: number;
  constructor(genome: string, w: number, h: number, o: { night?: boolean; still?: boolean } = {}) {
    this.w = w;
    this.h = h;
    this.r = new THREE.WebGLRenderer({ canvas: this.el, antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.r.setSize(w, h, false);
    this.el.style.width = w + 'px';
    this.el.style.height = h + 'px';
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.shadowMap.enabled = true;
    const sun = new THREE.DirectionalLight('#ffeedd', o.night ? 0.35 : 3.2);
    sun.position.set(-1.8, 8, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 6;
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
    this.u.uGl.value = o.night ? 1.6 : 0;
    const f = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.ShadowMaterial({ opacity: 0.35 }));
    f.rotation.x = -Math.PI / 2;
    f.receiveShadow = true;
    this.s.add(sun, new THREE.HemisphereLight('#dfe6f2', '#6b5a48', o.night ? 0.4 : 1.3), f);
    const g = fromB64(genome);
    this.c = new CreatureMesh(g, 1, this.u, 'high', { cut: false, phys: true });
    this.c.paint(0, g);
    this.c.mesh.setMatrixAt(0, new THREE.Matrix4());
    this.s.add(this.c.mesh);
    this.cam.aspect = w / h;
    if (o.still) this.spin = 0;
    requestAnimationFrame(this.loop);
  }
  private loop = (t: number) => {
    if (!this.on) return;
    if (!this.el.isConnected && this.t0) {
      this.end();
      return;
    }
    const dt = Math.min(0.1, (t - this.t0) / 1000);
    this.t0 = t;
    this.turn += this.spin * dt;
    this.u.uT.value = t / 1000;
    this.c.pose(0, t / 420, 0.55, 0, 0, 0, 0, 0, 0.4);
    this.c.flush(1);
    frame(this.c, this.cam, this.turn, this.w / this.h);
    this.cam.updateProjectionMatrix();
    this.r.render(this.s, this.cam);
    requestAnimationFrame(this.loop);
  };
  end() {
    this.on = false;
    this.c.dispose();
    this.r.dispose();
    this.r.forceContextLoss();
  }
}
