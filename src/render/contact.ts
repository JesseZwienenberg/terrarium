// Development page: a contact sheet of genomes. ?set=random|extreme|evolved&from=0&n=24&night=1
import * as THREE from 'three';
import { CreatureMesh } from './creature.ts';
import { G, GLEN, NG } from '../contracts/index.ts';
import { STOCK } from '../sim/stock.ts';
import { fromB64 } from '../sim/math.ts';
const Q = new URLSearchParams(location.search),
  set = Q.get('set') ?? 'random',
  from = +(Q.get('from') ?? 0),
  n = +(Q.get('n') ?? 24),
  cols = +(Q.get('cols') ?? 6),
  W = 200,
  rows = Math.ceil(n / cols),
  night = Q.has('night');
const R = new THREE.WebGLRenderer({
  canvas: document.getElementById('c') as HTMLCanvasElement,
  antialias: true,
  preserveDrawingBuffer: true,
});
R.setSize(cols * W, rows * W);
R.setScissorTest(true);
R.shadowMap.enabled = true;
R.toneMapping = THREE.ACESFilmicToneMapping;
const U = { uT: { value: 1 }, uGl: { value: night ? 1.6 : 0 }, uCut: { value: new THREE.Vector4() } };
let sd = 1;
const seed = (k: number) => {
    sd = (k * 48271 + 11) % 2147483647;
    for (let i = 0; i < 5; i++) rnd();
  },
  rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
let evolved: string[] = STOCK.graze.concat(STOCK.hunt);
if (set === 'evolved') {
  try {
    evolved = await (await fetch('/.cache/evolved.json')).json();
  } catch {
    /* none yet */
  }
}
const genome = (k: number): Uint8Array => {
  seed(k);
  const g = new Uint8Array(GLEN);
  for (let i = 0; i < NG; i++) g[i] = rnd() * 256;
  if (set === 'extreme') for (let i = 0; i < NG; i++) g[i] = rnd() < 0.5 ? rnd() * 25 : 230 + rnd() * 25;
  if (set === 'evolved') return fromB64(evolved[k % evolved.length]);
  return g;
};
const S = new THREE.Scene();
S.background = new THREE.Color(night ? '#05070c' : '#cfc4ae');
const sun = new THREE.DirectionalLight('#fff0dc', night ? 0.25 : 3.2);
sun.position.set(-3, 6, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(512, 512);
Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
S.add(sun, new THREE.HemisphereLight(night ? '#23407c' : '#dfe6f2', '#6b5a48', night ? 0.5 : 1.3));
const fl = new THREE.Mesh(
  new THREE.CircleGeometry(8, 40),
  new THREE.MeshStandardMaterial({ color: night ? '#0b0d12' : '#c9bda5', roughness: 1 }),
);
fl.rotation.x = -Math.PI / 2;
fl.receiveShadow = true;
S.add(fl);
const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
for (let k = 0; k < n; k++) {
  const g = genome(from + k),
    c = new CreatureMesh(g, 1, U, (Q.get('d') as 'low') ?? 'high', { cut: false, phys: true });
  c.paint(0, g);
  c.pose(0, k, 0.5, Q.has('rest') ? 1 : 0, Q.has('juv') ? 1 : 0, g[G.glide] > 150 ? 1 : 0, 0, 0, 0);
  c.mesh.setMatrixAt(0, new THREE.Matrix4());
  c.flush(1);
  S.add(c.mesh);
  const b = c.body,
    r = Math.max(b.length * 0.55, b.height * 0.62),
    x = ((b.head[0] + b.head[0] - b.length) / 2) * 0.35;
  cam.position.set(x + r * 2.6, b.height * 0.5 + r * 1.3, r * 4.6);
  cam.lookAt(x, b.height * 0.47, 0);
  const cx = (k % cols) * W,
    cy = (rows - 1 - Math.floor(k / cols)) * W;
  R.setViewport(cx, cy, W, W);
  R.setScissor(cx, cy, W, W);
  R.render(S, cam);
  S.remove(c.mesh);
  c.dispose();
}
(window as unknown as { ready: number }).ready = 1;
