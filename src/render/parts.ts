// Small modelling kit from the style prototype: merged parts with vertex colour and glow.
import * as THREE from 'three';
const V3 = THREE.Vector3;
export const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  ss = (a: number, b: number, x: number) => {
    x = cl((x - a) / (b - a));
    return x * x * (3 - 2 * x);
  },
  mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const hsh = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const vn = (x: number, y: number) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    f = x - i,
    g = y - j,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g);
  return mix(mix(hsh(i, j), hsh(i + 1, j), u), mix(hsh(i, j + 1), hsh(i + 1, j + 1), u), v);
};
export const fb = (x: number, y: number, o = 4) => {
  let s = 0,
    a = 0.5;
  for (let i = 0; i < o; i++) {
    s += a * vn(x, y);
    x = x * 2.03 + 17;
    y = y * 2.03 + 9;
    a *= 0.5;
  }
  return s;
};
export const lerpC = (k: THREE.Color, c: string, t: number) => k.lerp(new THREE.Color(c), cl(t));
export const T = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz));
type Paint = (k: THREE.Color, v: THREE.Vector3, n: THREE.Vector3) => number | void;
export class Part {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  g: number[] = [];
  i: number[] = [];
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4 | null, col: string, o: { glow?: string; f?: Paint } = {}) {
    const g = geo.clone();
    if (m) g.applyMatrix4(m);
    const P = g.attributes.position,
      N = g.attributes.normal,
      b = this.p.length / 3,
      v = new V3(),
      nn = new V3(),
      C = new THREE.Color(col),
      k = new THREE.Color(),
      Gc = new THREE.Color(o.glow || '#000');
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      nn.fromBufferAttribute(N, i);
      this.p.push(v.x, v.y, v.z);
      this.n.push(nn.x, nn.y, nn.z);
      let e = o.glow ? 1 : 0;
      k.copy(C);
      if (o.f) {
        const r = o.f(k, v, nn);
        if (r !== undefined) e = r as number;
      }
      this.c.push(k.r, k.g, k.b);
      this.g.push(Gc.r * e, Gc.g * e, Gc.b * e);
    }
    const ix = g.index;
    if (ix) for (let i = 0; i < ix.count; i++) this.i.push(b + ix.getX(i));
    else for (let i = 0; i < P.count; i++) this.i.push(b + i);
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry(),
      A = (n: string, a: number[]) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
    A('position', this.p);
    A('normal', this.n);
    A('color', this.c);
    A('aG', this.g);
    g.setIndex(this.i);
    return g;
  }
}
export function tube(pts: number[][], seg = 12, ring = 7) {
  const c = new THREE.CatmullRomCurve3(
      pts.map(p => new V3(p[0], p[1], p[2])),
      false,
      'catmullrom',
      0.5,
    ),
    W = new THREE.CatmullRomCurve3(pts.map(p => new V3(p[3], p[4] ?? p[3], 0))),
    pos: number[] = [],
    nor: number[] = [],
    ix: number[] = [],
    t = new V3(),
    q = new V3(),
    w = new V3(),
    up = new V3(),
    sid = new V3();
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    c.getPoint(u, q);
    c.getTangent(u, t);
    W.getPoint(u, w);
    sid.crossVectors(t, Math.abs(t.y) > 0.95 ? new V3(1, 0, 0) : new V3(0, 1, 0)).normalize();
    up.crossVectors(sid, t).normalize();
    for (let j = 0; j <= ring; j++) {
      const a = (j / ring) * Math.PI * 2,
        x = Math.cos(a),
        y = Math.sin(a);
      const d = sid.clone().multiplyScalar(x).addScaledVector(up, y);
      pos.push(q.x + d.x * w.x, q.y + d.y * w.x, q.z + d.z * w.x);
      nor.push(d.x, d.y, d.z);
    }
    if (i)
      for (let j = 0; j < ring; j++) {
        const a = (i - 1) * (ring + 1) + j,
          b = a + ring + 1;
        ix.push(a, b, a + 1, b, b + 1, a + 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  // keep outside faces outside whichever way the curve runs
  const A = new V3().fromArray(pos, ix[0] * 3),
    B = new V3().fromArray(pos, ix[1] * 3),
    C = new V3().fromArray(pos, ix[2] * 3),
    fn = B.sub(A).cross(C.sub(A));
  if (fn.dot(new V3().fromArray(nor, ix[0] * 3)) < 0)
    for (let i = 0; i < ix.length; i += 3) {
      const k = ix[i];
      ix[i] = ix[i + 1];
      ix[i + 1] = k;
    }
  g.setIndex(ix);
  return g;
}
export const weld = (g: THREE.BufferGeometry) => {
  const P = g.attributes.position,
    M = new Map<string, number>(),
    p: number[] = [],
    ix: number[] = [];
  for (let i = 0; i < P.count; i++) {
    const k = [P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 2e4)).join();
    if (!M.has(k)) {
      M.set(k, p.length / 3);
      p.push(P.getX(i), P.getY(i), P.getZ(i));
    }
    ix.push(M.get(k)!);
  }
  const q = new THREE.BufferGeometry();
  q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  q.setIndex(ix);
  q.computeVertexNormals();
  return q;
};
export const blob = (r: number, s: number, d: number) => {
  const g = new THREE.IcosahedronGeometry(r, d),
    P = g.attributes.position,
    v = new V3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    const n = 1 + (fb(v.x * 3.2 + s, v.y * 3.2 + v.z * 2.3 + s, 3) - 0.45) * 0.75;
    P.setXYZ(i, v.x * n, v.y * n * 0.82, v.z * n);
  }
  return weld(g);
};
