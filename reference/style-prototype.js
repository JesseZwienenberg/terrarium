import * as THREE from 'three';
const { Vector2: V2, Vector3: V3, Matrix4: M4, Color, Quaternion } = THREE;
const Q = new URLSearchParams(location.search),
  still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let sd = 7;
const rnd = (a = 1, b) => {
  sd = (sd * 16807) % 2147483647;
  const r = sd / 2147483647;
  return b === undefined ? r * a : a + r * (b - a);
};
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  ss = (a, b, x) => {
    x = cl((x - a) / (b - a));
    return x * x * (3 - 2 * x);
  },
  mix = (a, b, t) => a + (b - a) * t;
const hsh = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const vn = (x, y) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    f = x - i,
    g = y - j,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g);
  return mix(mix(hsh(i, j), hsh(i + 1, j), u), mix(hsh(i, j + 1), hsh(i + 1, j + 1), u), v);
};
const fb = (x, y, o = 4) => {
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

/* ---------- landscape ---------- */
const RAD = 9.2;
const RIV = [
  [-2.4, -2.6],
  [-0.7, -1.5],
  [-0.9, 0.2],
  [0.9, 1.4],
  [1.2, 3.2],
  [2.3, 4.6],
];
function river(x, z) {
  let d = 9;
  for (let i = 0; i + 1 < RIV.length; i++) {
    const [ax, az] = RIV[i],
      [bx, bz] = RIV[i + 1],
      ux = bx - ax,
      uz = bz - az,
      t = cl(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz));
    d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t));
  }
  return d + (vn(x * 1.6, z * 1.6) - 0.5) * 0.35;
}
function H(x, z) {
  let h = 0.42 + (fb(x * 0.33 + 5, z * 0.33 + 2) - 0.45) * 2.1;
  const m = Math.exp(-(((x + 3.7) / 3) ** 2 + ((z + 4.3) / 2.7) ** 2)),
    rg = 1 - Math.abs(fb(x * 0.62 + 3, z * 0.62, 4) * 2 - 0.95);
  h += m * (3.0 + 2.6 * rg * rg);
  h += Math.exp(-(((x - 5.2) / 2) ** 2 + ((z + 3.6) / 2.2) ** 2)) * 1.25;
  const lag = Math.hypot((x - 2.6) / 1.35, z - 7.6);
  h = mix(-1.55 + fb(x, z) * 0.7, h, ss(3.0, 5.0, lag));
  const r = river(x, z),
    up = ss(-3.2, 1.5, z);
  h -= (1 - ss(0.12, 0.75, r)) * mix(0.55, 0.85, up);
  if (r < 0.5) h = Math.min(h, mix(1.3, -0.12, ss(-2.6, 0.2, z)) + r * 0.5);
  return h;
}
const water = (x, z) => H(x, z) < 0.02;

/* ---------- mesh parts with colour, glow and leg data ---------- */
class Part {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.g = [];
    this.l = [];
    this.i = [];
  }
  add(geo, m, col, o = {}) {
    const g = geo.clone();
    if (m) g.applyMatrix4(m);
    const P = g.attributes.position,
      N = g.attributes.normal,
      b = this.p.length / 3,
      v = new V3(),
      nn = new V3(),
      C = new Color(col),
      k = new Color(),
      G = new Color(o.glow || '#000');
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      nn.fromBufferAttribute(N, i);
      this.p.push(v.x, v.y, v.z);
      this.n.push(nn.x, nn.y, nn.z);
      let e = o.glow ? 1 : 0;
      k.copy(C);
      if (o.f) {
        const r = o.f(k, v, nn, i);
        if (r !== undefined) e = r;
      }
      this.c.push(k.r, k.g, k.b);
      this.g.push(G.r * e, G.g * e, G.b * e);
      this.l.push(...(o.leg || [0, 0, 0]));
    }
    const ix = g.index;
    if (ix) for (let i = 0; i < ix.count; i++) this.i.push(b + ix.getX(i));
    else for (let i = 0; i < P.count; i++) this.i.push(b + i);
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry(),
      A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    A('position', this.p, 3);
    A('normal', this.n, 3);
    A('color', this.c, 3);
    A('aG', this.g, 3);
    A('aL', this.l, 3);
    g.setIndex(this.i);
    return g;
  }
}
const T = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new M4().compose(new V3(x, y, z), new Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz));
/* a smooth skin around a curve: [x,y,z,width,height] */
function tube(pts, seg = 28, ring = 14) {
  const c = new THREE.CatmullRomCurve3(
      pts.map(p => new V3(p[0], p[1], p[2])),
      false,
      'catmullrom',
      0.5,
    ),
    W = new THREE.CatmullRomCurve3(pts.map(p => new V3(p[3], p[4], 0))),
    pos = [],
    ix = [],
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
    const cap = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u * 2 - 1), 14)));
    for (let j = 0; j <= ring; j++) {
      const a = (j / ring) * Math.PI * 2;
      pos.push(
        ...q
          .clone()
          .addScaledVector(sid, Math.cos(a) * w.x * cap)
          .addScaledVector(up, Math.sin(a) * w.y * cap)
          .toArray(),
      );
    }
    if (i)
      for (let j = 0; j < ring; j++) {
        const a = (i - 1) * (ring + 1) + j,
          b = a + ring + 1;
        ix.push(a, a + 1, b, b, a + 1, b + 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  const N = g.attributes.normal;
  for (let i = 0; i <= seg; i++) {
    const a = i * (ring + 1),
      b = a + ring;
    const x = N.getX(a) + N.getX(b),
      y = N.getY(a) + N.getY(b),
      z = N.getZ(a) + N.getZ(b),
      l = Math.hypot(x, y, z) || 1;
    N.setXYZ(a, x / l, y / l, z / l);
    N.setXYZ(b, x / l, y / l, z / l);
  }
  if (g.attributes.normal.count && dot0(g) < 0) {
    const I = g.index.array;
    for (let i = 0; i < I.length; i += 3) {
      const k = I[i];
      I[i] = I[i + 1];
      I[i + 1] = k;
    }
    for (let i = 0; i < N.array.length; i++) N.array[i] *= -1;
  }
  return g;
}
function dot0(g) {
  const P = g.attributes.position,
    N = g.attributes.normal;
  let cx = 0,
    s = 0;
  const m = (P.count / 2) | 0,
    a = 15 * ((m / 15) | 0);
  for (let i = a; i < a + 15; i++) {
    let x = 0,
      y = 0,
      z = 0;
    for (let j = a; j < a + 14; j++) {
      x += P.getX(j) / 14;
      y += P.getY(j) / 14;
      z += P.getZ(j) / 14;
    }
    s += (P.getX(i) - x) * N.getX(i) + (P.getY(i) - y) * N.getY(i) + (P.getZ(i) - z) * N.getZ(i);
  }
  return s;
}
const SPH = new THREE.SphereGeometry(1, 14, 10),
  CON = new THREE.ConeGeometry(1, 1, 7),
  lerpC = (k, c, t) => k.lerp(new Color(c), cl(t));
const eye = (p, x, y, z, r, gl = '#fff') => {
  for (const s of [-1, 1])
    p.add(SPH, T(x, y, s * z, 0, 0, 0, r), '#f7f0dc')
      .add(SPH, T(x + r * 0.38, y + r * 0.1, s * (z + r * 0.5), 0, 0, 0, r * 0.68), '#15100f')
      .add(SPH, T(x + r * 0.75, y + r * 0.5, s * (z + r * 0.9), 0, 0, 0, r * 0.2), '#fff', { glow: gl });
};
const leg = (p, x, z, hip, r, ph, col, foot, knee = 0.08) =>
  p
    .add(
      tube(
        [
          [x, hip + r * 0.6, z * 0.82, r * 1.25, r * 1.25],
          [x + knee, hip * 0.55, z * 1.04, r * 0.85, r * 0.85],
          [x - knee * 0.5, hip * 0.16, z, r * 0.58, r * 0.58],
          [x + 0.015, 0.02, z, r * 0.8, r * 0.7],
        ],
        9,
        8,
      ),
      null,
      col,
      {
        leg: [hip, ph, 1],
        f: (k, v) => {
          lerpC(k, foot, 1 - (v.y / hip) * 1.6);
        },
      },
    )
    .add(SPH, T(x + r * 0.5, r * 0.32, z, 0, 0, 0, r * 1.25, r * 0.5, r * 0.95), foot, { leg: [hip, ph, 1] });

/* ---------- species ---------- */
const spots = (v, f, a) => (fb(v.x * f + 9, (v.y + v.z * Math.sign(v.z)) * f + 3, 2) > a ? 1 : 0);
const SP = {
  blauwrug: {
    n: 9,
    s: 0.98,
    v: 0.3,
    name: 'Blauwrug',
    info: 'planteneter, leeft in kuddes',
    g: [
      ['Grootte', 78],
      ['Pantser', 64],
      ['Snelheid', 31],
      ['Zicht', 45],
    ],
    make(p) {
      p.add(
        tube(
          [
            [-1.25, 0.62, 0, 0.03, 0.03],
            [-0.95, 0.72, 0, 0.09, 0.1],
            [-0.55, 0.92, 0, 0.29, 0.33],
            [-0.05, 1.05, 0, 0.4, 0.43],
            [0.4, 0.98, 0, 0.34, 0.37],
            [0.72, 0.84, 0, 0.2, 0.24],
            [0.98, 0.72, 0, 0.19, 0.2],
            [1.24, 0.6, 0, 0.15, 0.14],
            [1.36, 0.56, 0, 0.09, 0.09],
          ],
          46,
          14,
        ),
        null,
        '#2f6f9f',
        {
          glow: '#2ad7ff',
          f: (k, v, n) => {
            const top = ss(-0.35, 0.55, n.y);
            lerpC(k, '#efe0bd', 1 - top);
            const s = top > 0.3 ? spots(v, 5.5, 0.47) : 0;
            if (s) lerpC(k, '#8fd0da', 0.75);
            lerpC(k, '#1f4569', ss(0.75, 1.2, v.x) * 0.5);
            return s * 0.9;
          },
        },
      );
      for (let i = 0; i < 9; i++) {
        const x = -0.78 + i * 0.17,
          h = 0.12 + 0.25 * Math.sin(((i + 1) / 10) * 3.14);
        p.add(CON, T(x, 1.0 + 0.4 * Math.sin(((i + 1.2) / 10.2) * 3.14), 0, 0, 0, 0.35, 0.1, h * 1.5, 0.035), '#e98a4b', {
          glow: '#ff9a3c',
          f: (k, v) => {
            lerpC(k, '#ffd08a', ss(1.1, 1.65, v.y));
          },
        });
      }
      let i = 0;
      for (const [x, z] of [
        [-0.52, 0.24],
        [0.42, 0.24],
        [-0.52, -0.24],
        [0.42, -0.24],
      ])
        leg(p, x, z, 0.72, 0.115, [0, 3.14, 3.14, 0][i++], '#3b7ba6', '#1c3247');
      eye(p, 1.03, 0.85, 0.14, 0.055, '#9ff');
      for (const s of [-1, 1]) p.add(CON, T(0.86, 1.03, s * 0.13, s * 0.5, 0, -0.3, 0.035, 0.24, 0.035), '#f3e6c8');
    },
  },
  bijter: {
    n: 4,
    s: 1.0,
    v: 0.52,
    name: 'Moerasbijter',
    info: 'jager met zes poten',
    g: [
      ['Grootte', 61],
      ['Kaken', 88],
      ['Snelheid', 72],
      ['Zicht', 80],
    ],
    make(p) {
      const st = (k, v, n) => {
        const top = ss(-0.3, 0.45, n.y);
        lerpC(k, '#f0cf9a', 1 - top);
        const w = Math.sin(v.x * 17 + Math.sin(v.y * 7) * 1.1) > 0.35 && top > 0.22 ? 1 : 0;
        if (w) lerpC(k, '#33181c', 0.88);
        return w;
      };
      p.add(
        tube(
          [
            [-1.7, 0.52, 0, 0.015, 0.02],
            [-1.25, 0.42, 0, 0.06, 0.07],
            [-0.8, 0.44, 0, 0.15, 0.16],
            [-0.3, 0.5, 0, 0.24, 0.21],
            [0.25, 0.52, 0, 0.25, 0.22],
            [0.62, 0.56, 0, 0.17, 0.17],
            [0.88, 0.62, 0, 0.19, 0.17],
            [1.15, 0.6, 0, 0.13, 0.1],
            [1.42, 0.57, 0, 0.08, 0.06],
          ],
          52,
          14,
        ),
        null,
        '#d5572c',
        { glow: '#ff3d2a', f: st },
      ).add(
        tube(
          [
            [0.72, 0.5, 0, 0.09, 0.05],
            [0.95, 0.47, 0, 0.14, 0.055],
            [1.2, 0.45, 0, 0.1, 0.04],
            [1.38, 0.46, 0, 0.05, 0.03],
          ],
          14,
          10,
        ),
        null,
        '#a83d26',
      );
      for (const s of [-1, 1])
        for (let i = 0; i < 6; i++)
          p.add(CON, T(0.98 + i * 0.075, 0.515, s * (0.125 - i * 0.012), Math.PI, 0, 0, 0.014, 0.07, 0.014), '#fff6df', { glow: '#ffb' });
      for (let i = 0; i < 8; i++)
        p.add(CON, T(-0.95 + i * 0.17, 0.62 + 0.11 * Math.sin(i * 0.5), 0, 0, 0, 0.7, 0.035, 0.15, 0.02), '#46181d', { glow: '#ff5a36' });
      let i = 0;
      for (const x of [-0.5, 0, 0.46])
        for (const z of [0.25, -0.25]) leg(p, x, z, 0.42, 0.068, [0, 3.14, 3.14, 0, 0, 3.14][i++], '#b9482a', '#2d1517', 0.06);
      eye(p, 0.93, 0.755, 0.11, 0.05, '#ff6');
    },
  },
  stelt: {
    n: 5,
    s: 0.94,
    v: 0.26,
    name: 'Stelthals',
    info: 'eet blad van hoge bomen',
    g: [
      ['Grootte', 70],
      ['Nek', 93],
      ['Snelheid', 40],
      ['Zicht', 86],
    ],
    make(p) {
      p.add(
        tube(
          [
            [-0.62, 1.5, 0, 0.02, 0.02],
            [-0.42, 1.55, 0, 0.11, 0.12],
            [-0.1, 1.6, 0, 0.22, 0.24],
            [0.22, 1.66, 0, 0.18, 0.2],
            [0.42, 1.88, 0, 0.09, 0.1],
            [0.52, 2.25, 0, 0.062, 0.068],
            [0.55, 2.62, 0, 0.056, 0.06],
            [0.64, 2.86, 0, 0.085, 0.085],
            [0.8, 2.9, 0, 0.085, 0.075],
            [1.02, 2.82, 0, 0.035, 0.03],
          ],
          56,
          12,
        ),
        null,
        '#ea8f86',
        {
          glow: '#ff4fb0',
          f: (k, v, n) => {
            lerpC(k, '#fff0e2', ss(0.2, -0.6, n.y));
            const b = v.y > 1.85 && Math.sin(v.y * 22) > 0.1 ? 1 : 0;
            if (b) lerpC(k, '#8f3350', 0.8);
            else if (v.y < 1.9 && spots(v, 7, 0.5)) {
              lerpC(k, '#b04a63', 0.7);
              return 1;
            }
            return b;
          },
        },
      );
      for (let i = 0; i < 6; i++)
        p.add(
          CON,
          T(0.6 - i * 0.035, 3.0 - i * 0.035, 0, 0, 0, 0.25 + i * 0.24, 0.028, 0.3 - i * 0.02, 0.012),
          i % 2 ? '#ffd166' : '#4fb7a5',
          { glow: '#ffd166' },
        );
      let i = 0;
      for (const [x, z] of [
        [-0.28, 0.13],
        [0.18, 0.13],
        [-0.28, -0.13],
        [0.18, -0.13],
      ])
        leg(p, x, z, 1.48, 0.05, [0, 3.14, 3.14, 0][i++], '#e39a8c', '#6b2f45', 0.12);
      eye(p, 0.76, 2.94, 0.07, 0.04);
    },
  },
  hopper: {
    n: 18,
    s: 0.46,
    v: 0.62,
    name: 'Pluishopper',
    info: 'klein, snel en met velen',
    g: [
      ['Grootte', 14],
      ['Vacht', 82],
      ['Snelheid', 77],
      ['Zicht', 58],
    ],
    make(p) {
      p.add(new THREE.SphereGeometry(0.5, 30, 22), T(0, 0.72, 0, 0, 0, 0, 1.08, 0.95, 0.92), '#f2b544', {
        glow: '#ffe14d',
        f: (k, v, n) => {
          lerpC(k, '#fff1cf', ss(0.1, -0.7, n.y) + ss(0.55, 0.95, n.x) * 0.7);
          lerpC(k, '#b96d28', ss(0.55, 1, n.y) * 0.6);
          return ss(0.6, 0.95, n.y) * 0.8;
        },
      });
      for (let i = 0; i < 90; i++) {
        const a = rnd(6.28),
          b = Math.acos(rnd(-1, 0.98)),
          n = new V3(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a));
        if (n.x > 0.72 && n.y < 0.5) continue;
        const m = new M4().compose(
          new V3(n.x * 0.53, 0.72 + n.y * 0.47, n.z * 0.45),
          new Quaternion().setFromUnitVectors(
            new V3(0, 1, 0),
            n
              .clone()
              .add(new V3(-0.5, 0.1, 0))
              .normalize(),
          ),
          new V3(0.055, 0.2, 0.055),
        );
        p.add(CON, m, n.y > 0.3 ? '#cf8730' : '#f7cf7c');
      }
      for (const s of [-1, 1])
        p.add(
          tube(
            [
              [-0.02, 1.05, s * 0.2, 0.07, 0.07],
              [-0.12, 1.38, s * 0.28, 0.06, 0.13],
              [-0.3, 1.72, s * 0.36, 0.02, 0.05],
            ],
            10,
            8,
          ),
          null,
          '#d98f35',
          {
            glow: '#ffb84d',
            f: (k, v, n) => {
              if (n.x > 0.2) lerpC(k, '#ef9aa0', 0.8);
            },
          },
        );
      for (const s of [-1, 1]) {
        p.add(SPH, T(-0.05, 0.24, s * 0.22, 0, 0, 0, 0.2, 0.2, 0.13), '#e2a23c', { leg: [0.5, 0, 0.7] }).add(
          SPH,
          T(0.12, 0.07, s * 0.22, 0, 0, 0, 0.25, 0.075, 0.11),
          '#9b5a26',
          { leg: [0.5, 0, 0.7] },
        );
      }
      eye(p, 0.42, 0.84, 0.19, 0.095);
      p.add(SPH, T(0.545, 0.72, 0, 0, 0, 0, 0.05), '#5b2b2b');
    },
  },
  zweef: {
    n: 7,
    s: 0.92,
    v: 0.85,
    name: 'Zweefrog',
    info: 'zweeft op warme lucht',
    g: [
      ['Grootte', 52],
      ['Vleugels', 90],
      ['Snelheid', 83],
      ['Zicht', 74],
    ],
    make(p) {
      const g = new THREE.PlaneGeometry(1, 2, 18, 40),
        P = g.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const u = P.getX(i),
          v = P.getY(i),
          a = Math.abs(v);
        const ch = (1 - a) ** 0.8 * 0.62 + 0.03;
        P.setXYZ(i, u * ch * 1.5 - a * a * 0.42 + 0.1, 0.14 * (1 - a) ** 2 * (1 - 4 * u * u), v * 1.25);
      }
      g.computeVertexNormals();
      const back = g.clone();
      {
        const I = back.index.array;
        for (let i = 0; i < I.length; i += 3) {
          const k = I[i];
          I[i] = I[i + 1];
          I[i + 1] = k;
        }
        back.computeVertexNormals();
      }
      const wing = c => ({
        glow: '#8c6bff',
        leg: [0, 0, -1],
        f: (k, v) => {
          const e = ss(0.55, 1.2, Math.abs(v.z));
          lerpC(k, c, e);
          const s = spots({ x: v.x, y: 0, z: Math.abs(v.z) }, 6, 0.5);
          if (s) lerpC(k, '#efe6ff', 0.6);
          return s;
        },
      });
      p.add(g, null, '#5b4a9c', wing('#e77fa8'))
        .add(back, null, '#f0dfe9', wing('#f3b6c9'))
        .add(
          tube(
            [
              [-1.5, 0.02, 0, 0.008, 0.008],
              [-0.6, 0.04, 0, 0.03, 0.03],
              [-0.1, 0.08, 0, 0.14, 0.1],
              [0.4, 0.08, 0, 0.12, 0.09],
              [0.66, 0.05, 0, 0.05, 0.04],
            ],
            26,
            10,
          ),
          null,
          '#4b3c86',
          { glow: '#8c6bff' },
        );
      eye(p, 0.48, 0.12, 0.09, 0.035);
    },
  },
};

/* ---------- renderer and shared look ---------- */
const canvas = document.getElementById('c'),
  R = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance', preserveDrawingBuffer: Q.has('shot') });
R.outputColorSpace = THREE.LinearSRGBColorSpace;
R.toneMapping = THREE.NoToneMapping;
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFSoftShadowMap;
R.shadowMap.autoUpdate = false;
const S = new THREE.Scene(),
  cam = new THREE.PerspectiveCamera(30, 1, 0.5, 400);
const U = {
  uT: { value: 0 },
  uGl: { value: 0 },
  uM: { value: 0 },
  uSunD: { value: new V3() },
  uSunC: { value: new Color() },
  uSky: { value: new Color() },
  uHor: { value: new Color() },
  uDeep: { value: new Color() },
  uShal: { value: new Color() },
  hm: { value: null },
  uCut: { value: new THREE.Vector4() },
};
const NZ = `float h1(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return vn(p)*.55+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.15;}`;
function mat(kind, o = {}) {
  // kind: walk, wind, land, still
  const m = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: o.r ?? 0.62,
    metalness: 0,
    side: o.ds ? THREE.DoubleSide : THREE.FrontSide,
    clearcoat: o.cc || 0,
    clearcoatRoughness: 0.35,
    sheen: o.sheen || 0,
    sheenRoughness: 0.5,
    sheenColor: new Color('#ffe9c8'),
  });
  const V = {
    walk: `vec3 ph=iP;if(aL.z<-.5){float a=abs(position.z);transformed.y+=sin(ph.x-a*1.1)*a*a*.42;}else{float sw=sin(ph.x+aL.y)*ph.y;transformed.x+=sw*aL.z*(aL.x-position.y)*.55;transformed.y+=max(0.,cos(ph.x+aL.y))*ph.y*aL.z*.09;transformed.y+=(1.-step(.01,aL.z))*abs(sin(ph.x))*.03*ph.y;transformed.z+=sin(ph.x*.5+position.x*2.6)*.11*smoothstep(-.3,-1.4,position.x);float hd=smoothstep(.45,1.2,position.x)*step(position.y,1.7);transformed.y-=ph.z*hd*.42;}`,
    wind: `vec4 wp0=instanceMatrix*vec4(0.,0.,0.,1.);float w0=position.y*position.y*.02*${(o.w ?? 1).toFixed(2)};transformed.x+=sin(uT*1.4+wp0.x*1.3+wp0.z*.7+position.y)*w0;transformed.z+=cos(uT*1.1+wp0.z*1.7)*w0*.7;`,
    land: '',
    still: '',
  }[kind];
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 aG,aL;${kind === 'walk' ? 'attribute vec3 iP;' : ''}varying vec3 vG,vWp,vOp;uniform float uT;uniform vec4 uCut;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vG=aG;vOp=position;${V}${kind === 'wind' || kind === 'walk' ? `if(uCut.w>.01){vec3 cc=(instanceMatrix*vec4(0.,.5,0.,1.)).xyz;vec3 a=uCut.xyz-cameraPosition;float L=length(a);a/=L;vec3 b=cc-cameraPosition;float t=dot(b,a),q=length(b-a*t);float k=smoothstep(.36*L,.24*L,q*mix(.8,1.7,clamp(t/L,0.,1.)))*(1.-smoothstep(${kind === 'walk' ? '.80*L,.86*L' : '.90*L,.97*L'},t))*uCut.w;transformed*=1.-clamp(k*1.3,0.,1.);}` : ''}`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 wq=vec4(transformed,1.);
#ifdef USE_INSTANCING
wq=instanceMatrix*wq;
#endif
vWp=(modelMatrix*wq).xyz;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vG,vWp,vOp;uniform float uT,uGl,uM;uniform vec3 uShal;uniform vec4 uCut;${NZ}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>

${kind === 'land' ? 'float dn=fb(vWp*5.),d2=vn(vWp*24.);diffuseColor.rgb*=.78+.34*dn+.16*d2;if(vWp.y<.09)diffuseColor.rgb*=mix(.55,1.,smoothstep(-.02,.09,vWp.y));' : 'diffuseColor.rgb*=.93+.14*vn(vOp*30.);'}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance+=vG*uGl*(.75+.35*sin(uT*1.6+vWp.x*2.+vWp.z*1.3));${kind === 'land' ? 'float sh=smoothstep(.16,.0,abs(vWp.y-.03))*step(length(vWp.xz),9.15);totalEmissiveRadiance+=vec3(.02,.55,.62)*uGl*sh*(.25+.75*vn(vWp*9.+uT*.4));' : ''}`,
      );
  };
  m.customProgramCacheKey = () => kind + (o.w ?? 1) + (o.ds ? 1 : 0);
  return m;
}
const add = (geo, m, cast = 1, rec = 1) => {
  const k = new THREE.Mesh(geo, m);
  k.castShadow = !!cast;
  k.receiveShadow = !!rec;
  S.add(k);
  return k;
};

/* land surface */
{
  const RI = 120,
    SE = 260,
    p = [],
    c = [],
    ix = [],
    col = new Color(),
    C = k => new Color(k);
  const sand = C('#e6cc92'),
    grass = C('#6f9a3d'),
    lush = C('#3f7a3a'),
    rock = C('#857a70'),
    snow = C('#f6f7f5'),
    mud = C('#5a5a38'),
    bed = C('#b39d6c'),
    dirt = C('#8a6540');
  for (let i = 0; i <= RI; i++)
    for (let j = 0; j <= SE; j++) {
      const r = RAD * Math.pow(i / RI, 0.85),
        a = (j / SE) * Math.PI * 2,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r,
        h = H(x, z),
        e = 0.06,
        sl = Math.hypot(H(x + e, z) - H(x - e, z), H(x, z + e) - H(x, z - e)) / (2 * e),
        n = fb(x * 1.1 + 40, z * 1.1),
        mo = fb(x * 0.5 + 80, z * 0.5);
      p.push(x, h, z);
      col
        .copy(sand)
        .lerp(grass, ss(0.1, 0.3, h + (n - 0.5) * 0.2))
        .lerp(lush, ss(0.42, 0.58, mo) * ss(0.2, 0.5, h) * 0.85)
        .lerp(dirt, ss(0.75, 1.2, sl) * 0.8)
        .lerp(rock, ss(1.3, 2.1, h + (n - 0.5) * 1.2))
        .lerp(snow, ss(3.3, 3.9, h + (n - 0.5) * 1.4) * ss(2.6, 1.1, sl));
      if (x > 1.8 && z > 0.2 && h < 0.5) col.lerp(mud, 0.55 * ss(0.5, 0.1, h));
      if (h < 0.04) col.copy(bed).lerp(C('#4d6b5a'), ss(-0.1, -1.2, h));
      c.push(col.r, col.g, col.b);
      if (i && j) {
        const b = i * (SE + 1) + j;
        ix.push(b - SE - 2, b - SE - 1, b, b - SE - 2, b, b - 1);
      }
    }
  const g = new THREE.BufferGeometry(),
    z0 = new Float32Array(p.length);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setAttribute('aG', new THREE.BufferAttribute(z0, 3));
  g.setAttribute('aL', new THREE.BufferAttribute(z0, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  if (g.attributes.normal.getY(400) < 0) {
    const I = g.index.array;
    for (let i = 0; i < I.length; i += 3) {
      const k = I[i];
      I[i] = I[i + 1];
      I[i + 1] = k;
    }
    g.computeVertexNormals();
  }
  var land = add(g, mat('land', { r: 0.92 }));
}
/* cut-away side: soil layers and the edge of the lagoon */
{
  const N = 420,
    RY = 26,
    p = [],
    ix = [],
    wf = [];
  const B = -2.7;
  for (let j = 0; j <= N; j++) {
    const a = (j / N) * Math.PI * 2,
      x = Math.cos(a) * RAD,
      z = Math.sin(a) * RAD,
      h = H(x, z);
    for (let i = 0; i <= RY; i++) {
      const y = mix(B, h, i / RY),
        rr = 1 - (0.02 + 0.05 * fb(a * 9 + 3, y * 1.4)) * ss(0.0, 0.3, h - y);
      p.push(x * rr, y, z * rr);
      wf.push(h);
    }
    if (j)
      for (let i = 0; i < RY; i++) {
        const b = j * (RY + 1) + i,
          c = b - RY - 1;
        ix.push(c, b, c + 1, b, b + 1, c + 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('top', new THREE.Float32BufferAttribute(wf, 1));
  g.setIndex(ix);
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float top;varying vec3 vq;varying float vt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvq=position;vt=top;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vq;varying float vt;${NZ}`)
      .replace(
        '#include <color_fragment>',
        `float d=vt-vq.y;float a=atan(vq.z,vq.x);float w=d+fb(vec3(a*7.,vq.y*1.6,2.))*.5;vec3 k=mix(vec3(.10,.055,.03),vec3(.26,.13,.065),smoothstep(.2,.7,w));k=mix(k,vec3(.50,.27,.12),smoothstep(.85,.95,w));k=mix(k,vec3(.62,.42,.22),smoothstep(1.45,1.52,w));k=mix(k,vec3(.30,.24,.21),smoothstep(1.95,2.05,w));k=mix(k,vec3(.17,.15,.16),smoothstep(2.7,2.9,w));k*=.7+.6*vn(vec3(a*70.,vq.y*13.,1.));vec3 cp=vec3(a*20.,vq.y*3.,0.);float st=smoothstep(.66,.72,vn(cp*1.4));k=mix(k,vec3(.42,.38,.34)*(.7+.5*vn(cp*6.)),st*step(.5,w)*.8);float ro=smoothstep(.035,.0,abs(vn(vec3(a*16.,vq.y*2.2,5.))-.5))*smoothstep(1.3,.1,d);k=mix(k,vec3(.55,.40,.25),ro*.6);k=mix(k,vec3(.12,.25,.07),smoothstep(.1,.0,d)*step(.1,vt));diffuseColor.rgb=k;`,
      );
  };
  var side = add(g, m);
  const p2 = [],
    i2 = [];
  let v = 0;
  for (let j = 0; j <= N; j++) {
    const a = (j / N) * Math.PI * 2,
      x = Math.cos(a) * RAD,
      z = Math.sin(a) * RAD,
      h = Math.min(H(x, z), 0);
    p2.push(x, h, z, x, 0, z);
    if (j && h < -0.01) i2.push(v - 2, v, v - 1, v, v + 1, v - 1);
    v += 2;
  }
  const g2 = new THREE.BufferGeometry();
  g2.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3));
  g2.setIndex(i2);
  var wSide = new THREE.Mesh(
    g2,
    new THREE.ShaderMaterial({
      uniforms: U,
      transparent: true,
      side: THREE.DoubleSide,
      vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 p;uniform vec3 uShal,uDeep,uSunC;uniform float uT,uGl;${NZ}void main(){vec3 c=mix(uDeep,uShal,smoothstep(-1.4,0.,p.y));float s=smoothstep(.05,.0,abs(p.y+.02));float ray=fb(vec3(p.x*1.4+p.y*.5,uT*.15,p.z*.6));c+=uSunC*.05*ray*smoothstep(-1.6,0.,p.y);gl_FragColor=vec4(c+s*uShal*1.2,.78+.2*s);}`,
    }),
  );
  wSide.renderOrder = 3;
  S.add(wSide);
}
/* height texture and water */
{
  const n = 256,
    d = new Float32Array(n * n * 4);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) d[(j * n + i) * 4] = H(((i / (n - 1)) * 2 - 1) * 10, ((j / (n - 1)) * 2 - 1) * 10);
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  U.hm.value = t;
}
const waterM = new THREE.ShaderMaterial({
  uniforms: { ...U, big: { value: 0 } },
  transparent: true,
  vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
  fragmentShader: `varying vec3 w;uniform sampler2D hm;uniform float uT,uGl,uM,big;uniform vec3 uSunD,uSunC,uSky,uHor,uDeep,uShal;${NZ}
float hh(vec2 p){vec2 q=(p/20.+.5)*255.;vec2 i=floor(q),f=q-i;ivec2 k=ivec2(clamp(i,0.,254.));return mix(mix(texelFetch(hm,k,0).r,texelFetch(hm,k+ivec2(1,0),0).r,f.x),mix(texelFetch(hm,k+ivec2(0,1),0).r,texelFetch(hm,k+ivec2(1,1),0).r,f.x),f.y);}
void main(){float r=length(w.xz);float h=r<9.2?hh(w.xz):-2.2;float d=max(-h,0.);vec2 p=w.xz;float e=.04;float sc=mix(2.6,1.1,smoothstep(9.,60.,r));
#define WV(q) (fb(vec3((q)*sc+vec2(uT*.16,uT*.1),uT*.22))+.5*fb(vec3((q)*sc*2.7-uT*.2,uT*.3)))
float a=WV(p),b=WV(p+vec2(e,0.)),c=WV(p+vec2(0.,e));float am=.10*smoothstep(150.,14.,length(cameraPosition-w))+.012;vec3 N=normalize(vec3((a-b)/e*am,1.,(a-c)/e*am));vec3 V=normalize(cameraPosition-w);float F=.03+.97*pow(1.-max(dot(N,V),0.),5.);vec3 Rf=reflect(-V,N);vec3 sky=mix(uHor,uSky,smoothstep(0.,.5,Rf.y));vec3 body=mix(uShal,uDeep,smoothstep(.0,1.25,d));vec3 col=mix(body,sky,clamp(F*1.1,0.,1.));
float sp=pow(max(dot(Rf,uSunD),0.),260.)*3.+pow(max(dot(Rf,uSunD),0.),28.)*.16;col+=uSunC*sp;float fo=smoothstep(.13,.02,d+.05*sin(uT*1.2+a*9.)-.02)*smoothstep(.35,.6,a);col=mix(col,vec3(.95)*(uSunC*.35+.3)+uGl*vec3(.1,.8,.9),fo*.6*(1.-step(9.2,r)));col+=uGl*vec3(.0,.35,.45)*smoothstep(.62,.8,fb(vec3(p*2.2,uT*.12)))*.5;
gl_FragColor=vec4(col,mix(.42,.93,smoothstep(0.,.7,d)));if(r>9.19&&big<.5)discard;}`,
});
const lake = new THREE.Mesh(new THREE.CircleGeometry(RAD, 90), waterM);
lake.rotation.x = -Math.PI / 2;
lake.renderOrder = 2;
S.add(lake);
const sea = new THREE.Mesh(new THREE.RingGeometry(RAD - 0.02, 260, 90, 30), waterM.clone());
sea.material.uniforms = { ...waterM.uniforms, big: { value: 1 } };
sea.rotation.x = -Math.PI / 2;
sea.position.y = -0.005;
S.add(sea);

/* ---------- plants ---------- */
const DUM = new THREE.Object3D();
function scatter(geo, m, list, cast = 1) {
  const k = new THREE.InstancedMesh(geo, m, list.length);
  list.forEach(([x, y, z, s, r, t], i) => {
    DUM.position.set(x, y, z);
    DUM.rotation.set(rnd(-0.09, 0.09), r ?? rnd(6.28), rnd(-0.09, 0.09));
    DUM.scale.set(s, s * rnd(0.88, 1.16), s);
    DUM.updateMatrix();
    k.setMatrixAt(i, DUM.matrix);
    const v = t || [1, 1, 1],
      q = rnd(0.82, 1.14);
    k.setColorAt(i, new Color(v[0] * q, v[1] * q, v[2] * q));
  });
  k.castShadow = !!cast;
  k.receiveShadow = true;
  k.frustumCulled = false;
  S.add(k);
  return k;
}
const where = (n, f, sep = 0.5, all = []) => {
  const o = [];
  let g = 0;
  while (o.length < n && g++ < n * 90) {
    const a = rnd(6.28),
      r = Math.sqrt(rnd()) * (RAD - 0.35),
      x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      h = H(x, z);
    if (!f(x, z, h) || river(x, z) < 0.5) continue;
    if (all.some(q => Math.hypot(q[0] - x, q[2] - z) < sep)) continue;
    const e = [x, h - 0.04, z, 1];
    o.push(e);
    all.push(e);
  }
  return o;
};
const MEAD = (x, z) =>
  Math.hypot(x + 3.9, (z - 3.1) * 1.2) < 2.7 || Math.hypot(x - 4.2, (z - 0.1) * 1.1) < 2.1 || Math.hypot(x - 2.9, z + 2.4) < 1.2;
const taken = [],
  slope = (x, z) => Math.hypot(H(x + 0.1, z) - H(x - 0.1, z), H(x, z + 0.1) - H(x, z - 0.1)) / 0.2;
const weld = g => {
  const P = g.attributes.position,
    M = new Map(),
    p = [],
    ix = [];
  for (let i = 0; i < P.count; i++) {
    const k = [P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 2e4)).join();
    if (!M.has(k)) {
      M.set(k, p.length / 3);
      p.push(P.getX(i), P.getY(i), P.getZ(i));
    }
    ix.push(M.get(k));
  }
  const q = new THREE.BufferGeometry();
  q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  q.setIndex(ix);
  q.computeVertexNormals();
  return q;
};
const blob = (r, s, d) => {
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
{
  // bolle boom
  const p = new Part();
  p.add(
    tube(
      [
        [0, 0, 0, 0.13, 0.13],
        [0.04, 0.4, 0.02, 0.08, 0.08],
        [-0.03, 0.9, 0, 0.06, 0.06],
        [0.02, 1.3, 0, 0.03, 0.03],
      ],
      12,
      8,
    ),
    null,
    '#6b4a33',
  );
  let i = 0;
  for (const [x, y, z, r] of [
    [0, 1.35, 0, 0.52],
    [0.38, 1.15, 0.1, 0.36],
    [-0.36, 1.2, 0.16, 0.38],
    [0.02, 1.12, -0.36, 0.36],
    [0.1, 1.7, 0.05, 0.34],
    [-0.1, 1.08, 0.4, 0.3],
  ])
    p.add(blob(r, i++ * 7.3, 4), T(x, y, z), '#4f8a35', {
      glow: '#3bffb0',
      f: (k, v, n) => {
        lerpC(k, '#a8c94f', ss(0.0, 0.95, n.y) * 0.75);
        lerpC(k, '#24542f', ss(0, -0.8, n.y));
        return hsh(v.x * 31, v.y * 47 + v.z * 13) > 0.965 ? 1 : 0;
      },
    });
  const L = where(
    30,
    (x, z, h) => !MEAD(x, z) && h > 0.3 && h < 1.7 && slope(x, z) < 0.8 && fb(x * 0.5 + 80, z * 0.5) > 0.46,
    0.8,
    taken,
  ).map(e => ((e[3] = rnd(0.72, 1.22)), (e[4] = rnd(6.28)), (e[5] = rnd() > 0.82 ? [1.7, 0.85, 0.5] : [1, 1, 1]), e));
  scatter(p.geo(), mat('wind', { r: 0.85 }), L);
}
{
  // paddenboom
  const p = new Part(),
    prof = [
      [0, 0.52],
      [0.18, 0.5],
      [0.42, 0.4],
      [0.62, 0.22],
      [0.72, 0.04],
      [0.69, -0.02],
      [0.45, 0.05],
      [0.1, 0.12],
    ]
      .map(q => new V2(q[0], q[1]))
      .reverse();
  const cap = new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(26), 30);
  p.add(
    tube(
      [
        [0, 0, 0, 0.15, 0.15],
        [0.05, 0.5, 0, 0.09, 0.09],
        [0, 1.15, 0, 0.075, 0.075],
        [0, 1.4, 0, 0.1, 0.1],
      ],
      14,
      10,
    ),
    null,
    '#efe0c4',
    {
      f: (k, v) => {
        lerpC(k, '#c7a67c', ss(0.5, 0, v.y));
      },
    },
  );
  p.add(cap, T(0, 1.3, 0, 0.06), '#c8432f', {
    glow: '#ff5fc0',
    f: (k, v, n) => {
      if (n.y < -0.05) {
        k.set('#f4dfc0');
        return 0.9;
      }
      const a = Math.atan2(v.z, v.x),
        r = Math.hypot(v.x, v.z),
        s = vn(a * 2.6 + 20, r * 7.5) > 0.66 ? 1 : 0;
      if (s) k.set('#fff3dc');
      else lerpC(k, '#7d1f2b', ss(0.4, 0.75, r) * 0.7);
      return s;
    },
  });
  p.add(cap, T(0.36, 0.52, 0.18, 0.1, 0, -0.15, 0.42), '#dd6a3c', {
    glow: '#ff5fc0',
    f: (k, v, n) => {
      if (n.y < -0.05) {
        k.set('#f4dfc0');
        return 0.9;
      }
    },
  }).add(
    tube(
      [
        [0.3, 0, 0.16, 0.05, 0.05],
        [0.37, 0.3, 0.18, 0.035, 0.035],
        [0.36, 0.56, 0.18, 0.04, 0.04],
      ],
      8,
      7,
    ),
    null,
    '#efe0c4',
  );
  const L = where(13, (x, z, h) => !MEAD(x, z) && h > 0.16 && h < 1.1 && x > 0.6 && slope(x, z) < 0.7, 0.8, taken).map(
    e => ((e[3] = rnd(0.6, 1.3)), e),
  );
  scatter(p.geo(), mat('wind', { r: 0.42, cc: 0.5, w: 0.4 }), L);
}
{
  // varenpalm
  const p = new Part();
  p.add(
    tube(
      [
        [0, 0, 0, 0.1, 0.1],
        [0.1, 0.5, 0, 0.07, 0.07],
        [0.12, 1, 0.02, 0.055, 0.055],
        [0.06, 1.5, 0.02, 0.05, 0.05],
      ],
      18,
      8,
    ),
    null,
    '#8b6a45',
    {
      f: (k, v) => {
        if (Math.sin(v.y * 44) > 0.2) lerpC(k, '#5d442c', 0.7);
      },
    },
  );
  const fr = (L, dr, w) => {
    const pos = [],
      ix = [],
      n = 16;
    let v = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        x = Math.sin(t * 1.5) * L,
        y = 0.3 * Math.sin(t * 2.4) * L - t * t * dr;
      const wd = w * Math.sin(Math.min(1, t * 1.15 + 0.06) * 3.0) * (i % 2 ? 1 : 0.55);
      pos.push(x, y - 0.04 * (i % 2), -wd, x, y + 0.03, 0, x, y - 0.04 * (i % 2), wd);
      if (i) ix.push(v - 3, v - 2, v, v - 2, v + 1, v, v - 2, v - 1, v + 1, v - 1, v + 2, v + 1);
      v += 3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    return g;
  };
  for (let i = 0; i < 11; i++)
    p.add(
      fr(rnd(0.8, 1.05), rnd(0.3, 0.75), 0.17),
      T(0.06, 1.48, 0.02, 0, i * 0.571 + rnd(0.2), rnd(-0.05, 0.3)),
      i % 2 ? '#5fae5a' : '#3f9068',
      {
        glow: '#7dffcf',
        f: (k, v) => {
          const r = Math.hypot(v.x, v.z);
          lerpC(k, '#d6d65e', ss(0.5, 1, r) * 0.6);
          return ss(0.75, 0.95, r);
        },
      },
    );
  const L = where(
    13,
    (x, z, h) => !MEAD(x, z) && h > 0.1 && h < 0.55 && (z > 1.2 || Math.abs(x) > 5) && slope(x, z) < 0.6,
    0.85,
    taken,
  ).map(e => ((e[3] = rnd(0.7, 1.15)), e));
  scatter(p.geo(), mat('wind', { r: 0.6, ds: 1 }), L);
}
{
  // naaldboom
  const p = new Part();
  p.add(new THREE.CylinderGeometry(0.045, 0.08, 0.5, 7), T(0, 0.22, 0), '#5a3d2b');
  for (let i = 0; i < 6; i++) {
    const g = new THREE.ConeGeometry(0.5 - i * 0.072, 0.46, 15, 3),
      P = g.attributes.position;
    for (let k = 0; k < P.count; k++) {
      const a = Math.atan2(P.getZ(k), P.getX(k)),
        q = 1 + 0.22 * Math.sin(a * 7 + i * 2) * (P.getY(k) < 0 ? 1 : 0.4);
      P.setX(k, P.getX(k) * q);
      P.setZ(k, P.getZ(k) * q);
      if (P.getY(k) < -0.2) P.setY(k, P.getY(k) - 0.07 * Math.sin(a * 7 + i * 2 + 1.5));
    }
    g.computeVertexNormals();
    p.add(g, T(0, 0.5 + i * 0.235, 0, 0, i), '#2f5f4a', {
      glow: '#59a8ff',
      f: (k, v, n) => {
        lerpC(k, '#77996a', ss(0.2, 0.75, n.y) * 0.5);
        lerpC(k, '#e9f0ee', ss(1.2, 2, v.y) * 0.25);
        return hsh(v.x * 40, v.z * 40) > 0.95 ? 1 : 0;
      },
    });
  }
  const L = where(38, (x, z, h) => h > 1.05 && h < 3.1 && slope(x, z) < 1.7, 0.5, taken).map(e => ((e[3] = rnd(0.5, 0.95)), e));
  scatter(p.geo(), mat('wind', { r: 0.85, w: 0.6 }), L);
}
{
  // gras, riet, bloemen, stenen
  const p = new Part();
  for (let i = 0; i < 7; i++) {
    const g = new THREE.BufferGeometry(),
      a = rnd(6.28),
      l = rnd(0.12, 0.26),
      b = rnd(0.03, 0.12);
    const f = new V3(Math.cos(a), 0, Math.sin(a)),
      s = new V3(-f.z, 0, f.x).multiplyScalar(0.013);
    const o = f.clone().multiplyScalar(rnd(0.05));
    const P = [
      o.clone().add(s),
      o.clone().sub(s),
      o
        .clone()
        .addScaledVector(f, b * 0.4)
        .setY(l * 0.6)
        .add(s.clone().multiplyScalar(0.7)),
      o
        .clone()
        .addScaledVector(f, b * 0.4)
        .setY(l * 0.6)
        .sub(s.clone().multiplyScalar(0.7)),
      o.clone().addScaledVector(f, b).setY(l),
    ];
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        P.flatMap(v => v.toArray()),
        3,
      ),
    );
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        P.flatMap(() => [f.x * 0.3, 0.95, f.z * 0.3]),
        3,
      ),
    );
    g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
    p.add(g, null, '#537f2f', {
      glow: '#2dffb5',
      f: (k, v) => {
        lerpC(k, '#b7cf5c', ss(0, 0.2, v.y));
        return ss(0.19, 0.25, v.y) * 0.35;
      },
    });
  }
  const L = [];
  let g = 0;
  while (L.length < 4200 && g++ < 40000) {
    const a = rnd(6.28),
      r = Math.sqrt(rnd()) * (RAD - 0.08),
      x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      h = H(x, z);
    if (h < 0.17 || h > 1.75 || slope(x, z) > 0.9 || fb(x * 1.4 + 10, z * 1.4) < rnd(0.3, 0.56)) continue;
    L.push([x, h - 0.01, z, rnd(0.7, 1.35), rnd(6.28), rnd() > 0.8 ? [1.35, 1.05, 0.6] : [1, 1, 1]]);
  }
  scatter(p.geo(), mat('wind', { r: 0.8, ds: 1, w: 9 }), L, 0);
  const q = new Part();
  for (let i = 0; i < 9; i++) {
    const x = rnd(-0.14, 0.14),
      z = rnd(-0.14, 0.14),
      h = rnd(0.35, 0.7);
    q.add(
      tube(
        [
          [x, 0, z, 0.01, 0.01],
          [x + 0.02, h * 0.6, z, 0.009, 0.009],
          [x + 0.06, h, z, 0.006, 0.006],
        ],
        5,
        5,
      ),
      null,
      '#7f9a4a',
    );
    if (i % 2) q.add(SPH, T(x + 0.05, h * 0.96, z, 0, 0, -0.1, 0.02, 0.075, 0.02), '#6b3f22', { glow: '#ffa347' });
  }
  scatter(
    q.geo(),
    mat('wind', { r: 0.8, w: 3 }),
    where(60, (x, z, h) => h > -0.16 && h < 0.12, 0.22, []),
  );
  const f = new Part();
  for (let i = 0; i < 5; i++) {
    const x = rnd(-0.12, 0.12),
      z = rnd(-0.12, 0.12),
      h = rnd(0.1, 0.24);
    f.add(
      tube(
        [
          [x, 0, z, 0.007, 0.007],
          [x, h, z, 0.005, 0.005],
        ],
        3,
        4,
      ),
      null,
      '#5f8c3c',
    );
    for (let k = 0; k < 5; k++)
      f.add(
        SPH,
        T(x + Math.cos(k * 1.257) * 0.028, h, z + Math.sin(k * 1.257) * 0.028, 0, -k * 1.257, 0.3, 0.026, 0.008, 0.017),
        '#ffffff',
        { glow: '#ff8de0' },
      );
    f.add(SPH, T(x, h + 0.006, z, 0, 0, 0, 0.014), '#ffc533', { glow: '#fff2a0' });
  }
  scatter(
    f.geo(),
    mat('wind', { r: 0.6, w: 5 }),
    where(210, (x, z, h) => h > 0.22 && h < 1.4 && fb(x * 0.9 + 33, z * 0.9) > 0.5, 0.16, []).map(
      e => (
        (e[5] = [
          [1, 0.55, 0.62],
          [0.72, 0.66, 1],
          [1, 0.92, 0.5],
          [1, 1, 1],
        ][rnd(4) | 0]),
        e
      ),
    ),
    0,
  );
  const s = new Part();
  s.add(blob(0.3, 3, 3), null, '#8d847b', {
    f: (k, v, n) => {
      lerpC(k, '#6d7f4d', ss(0.5, 0.95, n.y) * 0.6);
    },
  })
    .add(blob(0.17, 9, 3), T(0.3, -0.03, 0.12), '#7b736c')
    .add(blob(0.11, 5, 2), T(-0.1, -0.05, 0.33), '#9b9187');
  scatter(
    s.geo(),
    mat('still', { r: 0.9 }),
    where(64, (x, z, h) => h > -0.25 && h < 3.2, 0.4, taken).map(e => ((e[3] = rnd(0.35, 1.25)), e)),
  );
}

/* ---------- animals: simple herd behaviour ---------- */
const herd = [],
  groups = {};
sd = 41;
for (const [key, s] of Object.entries(SP)) {
  const p = new Part();
  s.make(p);
  const g = p.geo(),
    ip = new THREE.InstancedBufferAttribute(new Float32Array(s.n * 3), 3);
  ip.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iP', ip);
  const k = new THREE.InstancedMesh(
    g,
    mat('walk', { r: key === 'hopper' ? 0.9 : 0.5, cc: key === 'hopper' ? 0 : 0.25, sheen: key === 'hopper' ? 1 : 0, ds: key === 'zweef' }),
    s.n,
  );
  k.castShadow = k.receiveShadow = true;
  k.frustumCulled = false;
  S.add(k);
  groups[key] = { k, ip };
  const home = {
    blauwrug: [
      [-3.9, 3.0],
      [4.3, -0.3],
    ],
    bijter: [
      [4.8, 2.0],
      [-5.8, 1.0],
    ],
    stelt: [
      [3.2, -2.0],
      [-2.6, 4.0],
    ],
    hopper: [
      [-2.5, 4.3],
      [-5.2, 3.4],
      [3.6, 0.6],
    ],
    zweef: [[-2, -2]],
  }[key];
  for (let i = 0; i < s.n; i++) {
    let x,
      z,
      g = 0;
    do {
      const h = home[i % home.length];
      x = h[0] + rnd(-1.7, 1.7) * (1 + g * 0.02);
      z = h[1] + rnd(-1.5, 1.5) * (1 + g * 0.02);
    } while (
      g++ < 200 &&
      key !== 'zweef' &&
      (water(x, z) ||
        slope(x, z) > 0.8 ||
        Math.hypot(x, z) > RAD - 0.8 ||
        taken.some(t => Math.hypot(t[0] - x, t[2] - z) < 0.42) ||
        herd.some(o => o.key !== 'zweef' && Math.hypot(o.x - x, o.z - z) < 0.3 + s.s * 0.75))
    );
    herd.push({
      key,
      s,
      i,
      x,
      z,
      a: rnd(6.28),
      ph: rnd(6.28),
      go: rnd(),
      gz: 0,
      w: rnd(6.28),
      t: rnd(9),
      sz: s.s * rnd(0.78, 1.12),
      y: 0,
      nx: 0,
      nz: 0,
      or: rnd(2.6, 5.6),
      oy: rnd(4.4, 6.6),
    });
  }
}
const qa = new Quaternion(),
  qb = new Quaternion(),
  vv = new V3(),
  up = new V3(0, 1, 0),
  nrm = new V3(),
  mm = new M4();
function live(dt, T0) {
  for (const o of herd) {
    if (o.key === 'zweef') {
      const a = T0 * 0.16 * (1 + o.i * 0.05) + o.i * 0.9;
      o.x = Math.cos(a) * o.or - 1;
      o.z = Math.sin(a) * o.or - 1.2;
      o.y = o.oy + Math.sin(T0 * 0.5 + o.i) * 0.3;
      o.a = -a - Math.PI / 2;
      o.ph += dt * 3.4;
      const e = groups.zweef;
      qa.setFromEuler(new THREE.Euler(-0.28, 0, 0));
      qb.setFromAxisAngle(up, o.a);
      qb.multiply(qa);
      mm.compose(vv.set(o.x, o.y, o.z), qb, new V3().setScalar(o.sz));
      e.k.setMatrixAt(o.i, mm);
      e.ip.setXYZ(o.i, o.ph, 1, 0);
      continue;
    }
    let dx = 0,
      dz = 0,
      run = 1;
    o.t -= dt;
    if (o.t < 0) {
      o.t = rnd(2, 7);
      o.go = rnd() > (o.key === 'hopper' ? 0.3 : 0.45) ? 1 : 0;
      o.w = o.a + rnd(-1.3, 1.3);
    }
    dx += Math.cos(o.w) * 0.7;
    dz -= Math.sin(o.w) * 0.7;
    let cx = 0,
      cz = 0,
      cn = 0;
    for (const q of herd) {
      if (q === o || q.key === 'zweef') continue;
      const X = q.x - o.x,
        Z = q.z - o.z,
        d = Math.hypot(X, Z) + 1e-4,
        gap = (o.sz + q.sz) * 0.85;
      if (d < gap) {
        dx -= (X / d) * (gap - d) * 7;
        dz -= (Z / d) * (gap - d) * 7;
      }
      if (q.key === o.key && d < 3) {
        cx += X;
        cz += Z;
        cn++;
      }
      if (q.key === 'bijter' && o.key !== 'bijter' && o.key !== 'stelt' && d < 1.5) {
        dx -= (X / d) * 3;
        dz -= (Z / d) * 3;
        o.go = 1;
        run = 1.9;
      }
      if (o.key === 'bijter' && q.key === 'hopper' && d < 1.7) {
        dx += (X / d) * 0.8;
        dz += (Z / d) * 0.8;
        o.go = 1;
        run = 1.25;
      }
    }
    if (cn) {
      dx += (cx / cn) * 0.22;
      dz += (cz / cn) * 0.22;
    }
    for (const t of taken) {
      const X = t[0] - o.x,
        Z = t[2] - o.z,
        d = Math.hypot(X, Z);
      if (d < 0.5) {
        dx -= (X / d) * 3;
        dz -= (Z / d) * 3;
      }
    }
    const L = 0.55,
      ax = o.x + Math.cos(o.a) * L,
      az = o.z - Math.sin(o.a) * L,
      r = Math.hypot(ax, az);
    if (r > RAD - 0.6) {
      dx -= o.x * 0.8;
      dz -= o.z * 0.8;
    }
    if (H(ax, az) < 0.06 || slope(ax, az) > 1.1) {
      let best = -9,
        ba = 0;
      for (let i = 0; i < 8; i++) {
        const a = o.a + i * 0.785,
          x = o.x + Math.cos(a) * L,
          z = o.z - Math.sin(a) * L,
          h = H(x, z),
          sc = -Math.abs(h - 0.6) - slope(x, z) * 0.6 - (h < 0.08 ? 5 : 0) - (Math.hypot(x, z) > RAD - 0.6 ? 5 : 0);
        if (sc > best) {
          best = sc;
          ba = a;
        }
      }
      dx += Math.cos(ba) * 5;
      dz -= Math.sin(ba) * 5;
      o.w = ba;
    }
    const want = Math.atan2(-dz, dx);
    let df = ((want - o.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const mv = o.go * run;
    o.a += cl(df, -1, 1) * dt * (o.go ? 2.4 : 0.2);
    o.sp = (o.sp ?? 0) + (mv - (o.sp ?? 0)) * Math.min(1, dt * 3);
    const v = (o.s.v * o.sp * o.sz) / o.s.s;
    const nx = o.x + Math.cos(o.a) * v * dt,
      nz = o.z - Math.sin(o.a) * v * dt;
    if (H(nx, nz) > 0.03 && Math.hypot(nx, nz) < RAD - 0.3) {
      o.x = nx;
      o.z = nz;
    }
    o.ph += ((v * dt) / (o.sz * 0.11)) * (o.key === 'stelt' ? 0.5 : 0.85);
    o.gz += ((o.go ? 0 : o.key === 'blauwrug' ? 1 : 0.0) - o.gz) * Math.min(1, dt * 1.6);
    const h = H(o.x, o.z),
      e = 0.22,
      gx = (H(o.x + e, o.z) - H(o.x - e, o.z)) / (2 * e),
      gz = (H(o.x, o.z + e) - H(o.x, o.z - e)) / (2 * e),
      k = Math.min(1, dt * 6 + (o.nx === 0 ? 1 : 0));
    o.nx += (-gx - o.nx) * k;
    o.nz += (-gz - o.nz) * k;
    nrm.set(o.nx * 0.75, 1, o.nz * 0.75).normalize();
    qa.setFromUnitVectors(up, nrm);
    qb.setFromAxisAngle(up, o.a);
    qa.multiply(qb);
    const hop = o.key === 'hopper' ? Math.abs(Math.sin(o.ph * 0.5)) * 0.22 * Math.min(1, o.sp) : 0;
    o.y = h - 0.015 + hop;
    mm.compose(vv.set(o.x, o.y, o.z), qa, new V3().setScalar(o.sz));
    const E = groups[o.key];
    E.k.setMatrixAt(o.i, mm);
    E.ip.setXYZ(o.i, o.ph, Math.min(1, o.sp), o.gz);
  }
  for (const g of Object.values(groups)) {
    g.k.instanceMatrix.needsUpdate = true;
    g.ip.needsUpdate = true;
  }
}

/* ---------- glass dome, table, surroundings ---------- */
const stage = new THREE.Group();
S.add(stage);
{
  const wood = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25 });
  wood.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vq;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvq=position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vq;${NZ}`)
      .replace(
        '#include <color_fragment>',
        'float g=vn(vec3(vq.x*.5,vq.y*9.,vq.z*3.5))*.6+vn(vec3(vq.x*1.1,vq.y*30.,vq.z*17.))*.4;diffuseColor.rgb=mix(vec3(.085,.034,.016),vec3(.30,.135,.058),g);',
      );
  };
  const pr = [
    [0, -2.55],
    [9.75, -2.55],
    [10.0, -2.62],
    [10.05, -2.85],
    [9.9, -2.98],
    [10.25, -3.1],
    [10.5, -3.35],
    [10.5, -3.7],
    [10.2, -3.8],
    [0, -3.8],
  ]
    .map(q => new V2(q[0], q[1]))
    .reverse();
  const base = new THREE.Mesh(new THREE.LatheGeometry(pr, 120), wood);
  base.castShadow = base.receiveShadow = true;
  const brass = new THREE.Mesh(
    new THREE.TorusGeometry(9.86, 0.09, 12, 160),
    new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 1, roughness: 0.25 }),
  );
  brass.rotation.x = Math.PI / 2;
  brass.position.y = -2.5;
  stage.add(base, brass);
  const tb = new THREE.Mesh(new THREE.CircleGeometry(120, 60), new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.55 }));
  tb.material.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vq;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvq=position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vq;${NZ}`)
      .replace(
        '#include <color_fragment>',
        'float pl=floor(vq.y/5.);float g=vn(vec3(vq.x*.12+pl*9.,vq.y*2.2,pl))*.6+vn(vec3(vq.x*.4,vq.y*9.,2.))*.4;diffuseColor.rgb=mix(vec3(.030,.017,.011),vec3(.105,.060,.036),g)*(.75+.5*h1(vec3(pl,3.,1.)));diffuseColor.rgb*=smoothstep(.0,.03,abs(fract(vq.y/5.)-.0));',
      );
  };
  tb.rotation.x = -Math.PI / 2;
  tb.position.y = -3.8;
  tb.receiveShadow = true;
  stage.add(tb);
  const [c, g] = (() => {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 150;
    return [c, c.getContext('2d')];
  })();
  g.fillStyle = '#c8973c';
  g.fillRect(0, 0, 640, 150);
  g.strokeStyle = '#5a3a12';
  g.lineWidth = 5;
  g.strokeRect(14, 14, 612, 122);
  g.fillStyle = '#3a240a';
  g.font = '600 58px Georgia,serif';
  g.textAlign = 'center';
  g.fillText('Eiland 1 · dag 214', 320, 95);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const pl = new THREE.Mesh(
    new THREE.CylinderGeometry(10.56, 10.56, 0.5, 30, 1, true, -0.24, 0.48),
    new THREE.MeshStandardMaterial({ map: t, metalness: 0.55, roughness: 0.35 }),
  );
  pl.position.y = -3.48;
  stage.add(pl);
  const dome = new THREE.Mesh(
    new THREE.LatheGeometry(
      new THREE.SplineCurve(
        [
          [9.86, -2.5],
          [9.86, 0],
          [9.86, 2.2],
          [9.6, 4.2],
          [8.8, 6.1],
          [7.3, 7.8],
          [5.2, 9.0],
          [2.7, 9.7],
          [0, 9.9],
        ].map(q => new V2(q[0], q[1])),
      ).getPoints(50),
      110,
    ),
    new THREE.ShaderMaterial({
      uniforms: U,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader:
        'varying vec3 n,w,o;void main(){o=position;n=normalize(mat3(modelMatrix)*normal);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
      fragmentShader: `varying vec3 n,w,o;${NZ}void main(){vec3 V=normalize(cameraPosition-w),N=normalize(n);float f=pow(1.-abs(dot(N,V)),3.2);vec3 Rr=reflect(-V,dot(N,V)<0.?-N:N);vec3 q=normalize(vec3(-.55,.62,.56));vec3 a=normalize(cross(q,vec3(0,1,0))),b=cross(a,q);vec2 p=vec2(dot(Rr,a),dot(Rr,b))/max(dot(Rr,q),.01);float win=0.;if(dot(Rr,q)>0.){vec2 z=abs(p);win=smoothstep(.36,.33,z.x)*smoothstep(.5,.47,z.y)*smoothstep(.012,.025,z.x)*smoothstep(.012,.025,abs(z.y-.06));}float fr=dot(N,V)>0.?1.:.45;gl_FragColor=vec4((vec3(1.,.93,.82)*f*.20+vec3(1.,.95,.86)*win*.17)*fr,1.);}`,
    }),
  );
  dome.renderOrder = 9;
  stage.add(dome);
}
const skyM = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: U,
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform float uM,uT;uniform vec3 uSky,uHor,uSunD,uSunC;${NZ}
void main(){vec3 v=normalize(d);vec3 c;if(uM<.5){float y=v.y;c=mix(vec3(.10,.050,.028),vec3(.022,.014,.014),smoothstep(-.1,.7,y));vec2 p=vec2(atan(v.x,-v.z),y);for(int i=0;i<26;i++){float f=float(i);vec2 q=vec2(h1(vec3(f,1.,2.))*6.283-3.1416,h1(vec3(f,5.,3.))*.62-.18);float r=.035+.05*h1(vec3(f,9.,1.));float e=length((p-q)*vec2(cos(y),1.));vec3 k=mix(vec3(1.,.55,.2),vec3(1.,.82,.55),h1(vec3(f,2.,7.)));if(h1(vec3(f,4.,4.))>.8)k=vec3(.45,.65,1.);c+=k*smoothstep(r,r*.86,e)*(.10+.22*h1(vec3(f,7.,7.)))*(.8+.35*smoothstep(r*.6,r,e));}}
else if(uM<1.5){c=mix(uHor,uSky,pow(clamp(v.y*2.6,0.,1.),.75));float s=max(dot(v,uSunD),0.);c+=uSunC*(pow(s,900.)*6.+pow(s,24.)*.28+pow(s,4.)*.10);vec2 q=v.xz/max(v.y+.07,.03)*.8;float n=fb(vec3(q*.9,uT*.01))*.62+fb(vec3(q*2.9+4.,uT*.02))*.38;float k=smoothstep(.42,.60,n)*smoothstep(.0,.05,v.y);vec3 cc=mix(vec3(.50,.34,.50),vec3(1.25,.72,.52),smoothstep(.5,.78,n+.2*s));c=mix(c,cc,k*.82);}
else if(uM<2.5){c=mix(vec3(.001,.006,.014),vec3(.003,.002,.012),smoothstep(-.3,.6,v.y));float n=fb(v*3.);c+=vec3(.002,.016,.030)*n*n+vec3(.03,.004,.045)*pow(fb(v*2.+5.),4.);float s=h1(floor(v*190.));c+=step(.9975,s)*vec3(.5,.8,1.)*.55*h1(floor(v*190.)+3.);}
else c=vec3(.93,.87,.75);gl_FragColor=vec4(c,1.);}`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 40, 24), skyM);
S.add(sky);
/* spores */
const spores = (() => {
  const n = 420,
    p = [];
  for (let i = 0; i < n; i++) {
    const a = rnd(6.28),
      r = Math.sqrt(rnd()) * 11;
    p.push(Math.cos(a) * r, rnd(-0.5, 7), Math.sin(a) * r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const m = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...U, px: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader:
        'uniform float uT,px;varying float a;void main(){vec3 p=position;p.y=mod(p.y+uT*.12*(.5+fract(p.x*9.)),7.5)-.4;p.x+=sin(uT*.3+p.z*2.)*.4;p.z+=cos(uT*.25+p.x*2.)*.4;a=fract(p.z*31.);vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=px*(.045+.07*a)/-v.z;}',
      fragmentShader:
        'uniform float uGl,uM;uniform vec3 uSunC;varying float a;void main(){float d=length(gl_PointCoord-.5);float s=smoothstep(.5,.05,d);vec3 c=uM>1.5?mix(vec3(.2,.9,1.),vec3(1.,.45,.85),step(.7,a))*1.4:uSunC*.10;gl_FragColor=vec4(c*s,1.);}',
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 8;
  S.add(m);
  return m;
})();

/* ---------- light ---------- */
const sun = new THREE.DirectionalLight('#fff', 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 5, far: 70 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 5;
S.add(sun, sun.target);
const fill = new THREE.HemisphereLight('#fff', '#333', 1),
  rim = new THREE.DirectionalLight('#88f', 0);
S.add(fill, rim);
const pm = new THREE.PMREMGenerator(R),
  envs = [];
function env(i) {
  if (envs[i]) return envs[i];
  const s = new THREE.Scene(),
    box = (c, k, w, h, d, x, y, z) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshBasicMaterial({ color: new Color(c).multiplyScalar(k), side: THREE.DoubleSide }),
      );
      m.position.set(x, y, z);
      s.add(m);
    };
  if (i === 0) {
    box('#4a3c34', 0.8, 30, 30, 30, 0, 8, 0);
    box('#fff0d8', 14, 7, 9, 0.2, -9, 11, 10);
    box('#ffb066', 7, 5, 5, 0.2, 12, 6, -8);
    box('#8fb4ff', 3, 9, 3, 0.2, 4, 13, 6);
  } else if (i === 1) {
    box('#6f8fc4', 1, 60, 30, 60, 0, 15, 0);
    box('#ffb07a', 3.4, 60, 7, 0.2, 0, 3, -28);
    box('#4c6a58', 0.6, 60, 0.2, 60, 0, -0.2, 0);
  } else if (i === 2) {
    box('#0b1d3c', 0.8, 30, 30, 30, 0, 8, 0);
    box('#2a6cff', 2, 12, 5, 0.2, 0, 12, -12);
    box('#b03cff', 1.4, 0.2, 8, 8, 13, 5, 0);
  } else box('#fff', 1, 30, 30, 30, 0, 8, 0);
  return (envs[i] = pm.fromScene(s, 0.03).texture);
}

/* ---------- post ---------- */
const HF = THREE.HalfFloatType,
  rtM = new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: HF });
rtM.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
const mk = () => new THREE.WebGLRenderTarget(4, 4, { type: HF, depthBuffer: false }),
  rA = mk(),
  rB = mk(),
  b1 = mk(),
  b2 = mk(),
  rC = mk();
const fs = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)),
  fS = new THREE.Scene(),
  fC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
fs.frustumCulled = false;
fS.add(fs);
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
  pass = (m, rt) => {
    fs.material = m;
    R.setRenderTarget(rt);
    R.render(fS, fC);
  };
const P = {
  t: { value: rtM.texture },
  dp: { value: rtM.depthTexture },
  ao: { value: rB.texture },
  bl: { value: b1.texture },
  rs: { value: new V2() },
  nf: { value: new V2(0.5, 400) },
  tf: { value: new V2() },
  foc: { value: 30 },
  ap: { value: 1 },
  bk: { value: 0.4 },
  ex: { value: 1 },
  tint: { value: new Color() },
  haz: { value: new Color() },
  hz: { value: 0 },
  vig: { value: 0.4 },
  sat: { value: 1 },
  ...U,
};
const DEP = `uniform sampler2D dp;uniform vec2 nf,tf;float ld(vec2 q){float z=texture2D(dp,q).r*2.-1.;return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x));}vec3 vp(vec2 q){float d=ld(q);return vec3((q*2.-1.)*tf*d,-d);}`;
const aoM = new THREE.ShaderMaterial({
  uniforms: P,
  vertexShader: VS,
  fragmentShader: `varying vec2 u;uniform vec2 rs;${DEP}${NZ}void main(){vec3 p=vp(u);if(-p.z>150.){gl_FragColor=vec4(1.);return;}vec2 e=1.6/rs;vec3 r=vp(u+vec2(e.x,0.))-p,l=p-vp(u-vec2(e.x,0.)),t=vp(u+vec2(0.,e.y))-p,b=p-vp(u-vec2(0.,e.y));vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));float a0=h1(vec3(gl_FragCoord.xy,1.))*6.283,o=0.;for(int i=0;i<14;i++){float f=(float(i)+.5)/14.;float a=a0+f*24.;float R=.75*f;vec2 q=u+vec2(cos(a),sin(a))*R/(tf*-p.z)*.5;vec3 v=vp(q)-p;float d2=dot(v,v);o+=max(0.,dot(v,N)-.02*-p.z*.05)/(d2+.03)*smoothstep(1.,.2,sqrt(d2)/.95);}gl_FragColor=vec4(clamp(1.-o*.17,0.,1.));}`,
});
const aoB = new THREE.ShaderMaterial({
  uniforms: { ...P, s: { value: rA.texture } },
  vertexShader: VS,
  fragmentShader: `varying vec2 u;uniform sampler2D s;uniform vec2 rs;${DEP}void main(){float d=ld(u),a=0.,w=0.;for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){vec2 q=u+vec2(float(x),float(y))*2./rs;float k=exp(-abs(ld(q)-d)*3.);a+=texture2D(s,q).r*k;w+=k;}gl_FragColor=vec4(a/w);}`,
});
const blM = new THREE.ShaderMaterial({
  uniforms: { t: { value: null }, d: { value: new V2() }, th: { value: 0 } },
  vertexShader: VS,
  fragmentShader:
    'varying vec2 u;uniform sampler2D t;uniform vec2 d;uniform float th;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-6;i<=6;i++){float f=float(i),g=exp(-f*f/16.);vec3 c=min(texture2D(t,u+d*f).rgb,vec3(6.));if(th>0.)c*=smoothstep(th,th*2.,max(c.r,max(c.g,c.b)));s+=c*g;w+=g;}gl_FragColor=vec4(s/w,1.);}',
});
const mixM = new THREE.ShaderMaterial({
  uniforms: P,
  vertexShader: VS,
  fragmentShader: `varying vec2 u;uniform sampler2D t,ao,bl;uniform float bk,uM,hz,foc;uniform vec3 haz,uSunC;${DEP}void main(){vec3 c=texture2D(t,u).rgb;float d=ld(u),a=texture2D(ao,u).r;a=mix(1.,a,smoothstep(200.,120.,d));if(uM<2.5)c*=mix(vec3(.30,.26,.34),vec3(1.),a);c=mix(c,haz,(1.-exp(-max(d-foc*1.08,0.)*hz))*step(d,250.));c+=texture2D(bl,u).rgb*bk;gl_FragColor=vec4(c,a);}`,
});
const outM = new THREE.ShaderMaterial({
  uniforms: { ...P, m: { value: rC.texture } },
  vertexShader: VS,
  fragmentShader: `varying vec2 u;uniform sampler2D m;uniform vec2 rs;uniform float foc,ap,ex,uM,uT,vig,sat;uniform vec3 tint;${DEP}${NZ}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}vec3 srgb(vec3 c){return mix(1.055*pow(max(c,0.),vec3(1./2.4))-.055,c*12.92,step(c,vec3(.0031308)));}
float coc(float d){return clamp(abs(1./foc-1./d)*foc*ap,0.,1.);}
float ht(vec2 p,float a,float f,float w){float c=cos(a),s=sin(a);p=mat2(c,-s,s,c)*p;float x=p.y/f+vn(vec3(p*.02,a*7.))*1.6;w*=.5+.9*vn(vec3(p.x*.03,floor(x)*3.7,a));float aa=1.4/f;return smoothstep(w+aa,w-aa,abs(fract(x)-.5)*2.);}
void main(){vec3 c;if(uM<2.5){float d0=ld(u),c0=coc(d0);vec3 s=texture2D(m,u).rgb;float w=1.;float R=.016*rs.y;if(ap>0.)for(int i=0;i<34;i++){float f=sqrt((float(i)+.5)/34.),a=float(i)*2.39996;vec2 q=u+vec2(cos(a),sin(a))*f*R/rs*max(c0,.35);float dq=ld(q),k=coc(dq);float g=dq>d0+.4?smoothstep(f-.25,f+.05,min(k,c0*1.3)):smoothstep(f-.2,f+.1,k);if(ap*c0<.02&&k<.05)g=0.;vec3 v=texture2D(m,q).rgb;g*=1.+dot(v,vec3(.25));s+=v*g;w+=g;}c=s/w;c=aces(c*ex*tint);c=srgb(c);float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,sat);vec2 p=(u-.5);c*=1.-vig*smoothstep(.18,.75,length(p));c+=(h1(vec3(gl_FragCoord.xy,floor(uT*20.)))-.5)*.02;}
else{float k=rs.y/900.;vec2 wb=(vec2(vn(vec3(u*rs*.02/k,floor(uT*4.))),vn(vec3(u*rs*.02/k,9.+floor(uT*4.))))-.5)*3.2*k/rs;vec2 q=u+wb;vec2 e=1.15*k/rs;float d=ld(q);float dl=ld(q-vec2(e.x,0.)),dr=ld(q+vec2(e.x,0.)),du=ld(q+vec2(0.,e.y)),dd=ld(q-vec2(0.,e.y));float lap=abs(dl+dr-2.*d)+abs(du+dd-2.*d);float ed=smoothstep(.006,.022,lap/d*foc*.10)*mix(1.,.55,smoothstep(.02,.004,abs(dl-d)+abs(du-d)));vec3 a=texture2D(m,q).rgb;vec3 c1=texture2D(m,q+e*vec2(1.,1.)).rgb,c2=texture2D(m,q-e*vec2(1.,1.)).rgb;float ce=length(srgb(c1)-srgb(c2));ed=max(ed,smoothstep(.20,.55,ce)*.55);float bg=step(200.,d);vec3 pap=vec3(.955,.915,.825);vec3 lit=srgb(clamp(a*1.05,0.,1.));float tone=dot(lit,vec3(.3,.6,.1))*mix(.55,1.,texture2D(m,q).a);float bl=fb(vec3(u*rs*.012/k,2.));vec3 w=mix(pap,pow(lit,vec3(.72))*1.12,.78);w=mix(w,pap,smoothstep(.5,.8,bl)*.5);w*=1.-.05*smoothstep(.04,.0,abs(bl-.5));w=mix(vec3(dot(w,vec3(.33))),w,1.12);
vec2 g=u*rs/k;float ink=max(ht(g,.78,4.6,(1.-smoothstep(.20,.46,tone))*.55),ht(g,-.6,4.2,(1.-smoothstep(.08,.27,tone))*.6));ink=max(ink*.75,ed);c=mix(w,vec3(.13,.10,.12),ink*.88);if(bg>.5&&ed<.3)c=pap;c*=.95+.09*fb(vec3(gl_FragCoord.xy*.3,1.));c*=1.-.14*smoothstep(.3,.8,length(u-.5));c=mix(c,vec3(.55,.40,.24),smoothstep(.62,.9,fb(vec3(u*3.,4.)))*.10);}
gl_FragColor=vec4(c,1.);}`,
});

/* ---------- styles ---------- */
let yaw = 0.32,
  pit = 0.46,
  zoom = 1,
  ty = 0.32,
  tp = 0.46,
  tz = 1,
  fol = null,
  fk = 0;
const STY = [
  {
    sun: '#fff0dc',
    k: 4.4,
    sp: [-13, 19, 13],
    sky: '#cfd8e8',
    gr: '#4a4038',
    hemi: 0.75,
    env: 0.9,
    rim: '#ff9a50',
    rk: 1.5,
    rp: [14, 6, -14],
    glow: 0,
    ap: 1.7,
    bk: 0.16,
    th: 1.6,
    ex: 0.92,
    tint: '#fffaf4',
    hz: 0,
    haz: '#000',
    vig: 0.6,
    sat: 1.04,
    usky: '#c9d6e2',
    hor: '#ffd9a8',
    deep: '#0f5f74',
    shal: '#4fb8ae',
    stage: 1,
    sea: 0,
  },
  {
    sun: '#ffb878',
    k: 6.2,
    sp: [-15, 8.5, -17],
    sv: [-9.5, 1.75, -19],
    sky: '#9db8e4',
    gr: '#4c4a3a',
    hemi: 1.15,
    env: 0.9,
    rim: '#ffd9b8',
    rk: 1.5,
    rp: [10, 12, 14],
    glow: 0,
    ap: 0.22,
    bk: 0.3,
    th: 1.7,
    ex: 0.92,
    tint: '#fff',
    hz: 0.0075,
    haz: '#f0b48c',
    vig: 0.32,
    sat: 1.12,
    usky: '#3f78c6',
    hor: '#ffb27c',
    deep: '#0c3f5c',
    shal: '#3f9c9c',
    stage: 0,
    sea: 1,
  },
  {
    sun: '#5f86ff',
    k: 1.3,
    sp: [-10, 16, -12],
    sky: '#23407c',
    gr: '#160a2c',
    hemi: 0.5,
    env: 0.45,
    rim: '#c04cff',
    rk: 0.35,
    rp: [14, 5, 6],
    glow: 1.6,
    ap: 0.22,
    bk: 0.75,
    th: 0.55,
    ex: 1.12,
    tint: '#f2f8ff',
    hz: 0,
    haz: '#000',
    vig: 0.5,
    sat: 1.18,
    usky: '#0a1c48',
    hor: '#0c4560',
    deep: '#02131f',
    shal: '#07485a',
    stage: 0,
    sea: 0,
  },
  {
    sun: '#ffffff',
    k: 2.6,
    sp: [-13, 17, 9],
    sky: '#ffffff',
    gr: '#b9ad98',
    hemi: 1.5,
    env: 0.25,
    rim: '#fff',
    rk: 0,
    rp: [1, 1, 1],
    glow: 0,
    ap: 0,
    bk: 0,
    th: 9,
    ex: 1,
    tint: '#fff',
    hz: 0,
    haz: '#000',
    vig: 0,
    sat: 1,
    usky: '#e6eef0',
    hor: '#f4efe0',
    deep: '#3f8aa0',
    shal: '#9fd0c8',
    stage: 0,
    sea: 0,
  },
];
const VIEW = [
  [0.32, 0.285, 1],
  [0.62, 0.15, 0.62],
  [0.32, 0.5, 0.92],
  [0.32, 0.56, 0.95],
];
let mode = 0;
function setMode(i) {
  mode = i;
  if (!fol) {
    ty = VIEW[i][0] + Math.round((ty - VIEW[i][0]) / 6.283) * 6.283;
    tp = VIEW[i][1];
    tz = VIEW[i][2];
  }
  const s = STY[i];
  sun.color.set(s.sun);
  sun.intensity = s.k;
  sun.position.set(...s.sp).multiplyScalar(1.5);
  fill.color.set(s.sky);
  fill.groundColor.set(s.gr);
  fill.intensity = s.hemi;
  rim.color.set(s.rim);
  rim.intensity = s.rk;
  rim.position.set(...s.rp);
  S.environment = env(i);
  S.environmentIntensity = s.env;
  U.uGl.value = s.glow;
  U.uM.value = i;
  U.uSunD.value.set(...(s.sv || s.sp)).normalize();
  U.uSunC.value.set(s.sun).multiplyScalar(s.k * 0.28);
  U.uSky.value.set(s.usky);
  U.uHor.value.set(s.hor);
  U.uDeep.value.set(s.deep);
  U.uShal.value.set(s.shal);
  P.bk.value = s.bk;
  P.ex.value = s.ex;
  P.tint.value.set(s.tint);
  P.hz.value = s.hz;
  P.haz.value.set(s.haz);
  P.vig.value = s.vig;
  P.sat.value = s.sat;
  stage.visible = !!s.stage;
  sea.visible = !!s.sea;
  spores.visible = i !== 3;
  document.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m == i));
}
document.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => setMode(+b.dataset.m)));

/* ---------- camera and touch ---------- */
const ov = document.getElementById('o'),
  og = ov.getContext('2d'),
  card = document.getElementById('card');
let scale = Math.min(devicePixelRatio || 1, 1.6),
  VW = 1,
  VH = 1;
function size() {
  VW = innerWidth;
  VH = innerHeight;
  const X = Math.max(8, (VW * scale) | 0),
    Y = Math.max(8, (VH * scale) | 0);
  R.setPixelRatio(scale);
  R.setSize(VW, VH, false);
  cam.aspect = VW / VH;
  for (const r of [rtM, rC]) r.setSize(X, Y);
  for (const r of [rA, rB]) r.setSize(X >> 1, Y >> 1);
  for (const r of [b1, b2]) r.setSize(X >> 2, Y >> 2);
  P.rs.value.set(X, Y);
  ov.width = VW * 2;
  ov.height = VH * 2;
}
const tgt = new V3(0, 0.2, 0),
  pts = new Map();
let moved = 0,
  pd = 0;
canvas.addEventListener('pointerdown', e => {
  pts.set(e.pointerId, [e.clientX, e.clientY]);
  moved = 0;
  canvas.setPointerCapture(e.pointerId);
  document.getElementById('hint').style.opacity = 0;
  pd = 0;
});
canvas.addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p[0],
    dy = e.clientY - p[1];
  moved += Math.abs(dx) + Math.abs(dy);
  p[0] = e.clientX;
  p[1] = e.clientY;
  if (pts.size === 1) {
    ty -= dx * 0.006;
    tp = cl(tp + dy * 0.005, 0.1, 1.3);
  } else {
    const [a, b] = [...pts.values()],
      d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pd) tz = cl((tz * pd) / d, 0.3, 1.5);
    pd = d;
  }
});
for (const n of ['pointerup', 'pointercancel'])
  canvas.addEventListener(n, e => {
    if (n === 'pointerup' && moved < 9 && pts.size === 1) pick(e.clientX, e.clientY);
    pts.delete(e.pointerId);
    pd = 0;
  });
canvas.addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    tz = cl(tz * Math.exp(e.deltaY * 0.001), 0.3, 1.5);
  },
  { passive: false },
);
addEventListener('keydown', e => {
  const d = { ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
  if (d) {
    ty += d[0];
    tp = cl(tp + d[1], 0.1, 1.3);
  }
  if (e.key === 'Escape') follow(null);
});
function pick(x, y) {
  let b = null,
    bd = 46;
  for (const o of herd) {
    vv.set(o.x, o.y + o.sz * 0.7, o.z).project(cam);
    const d = Math.hypot(((vv.x + 1) / 2) * VW - x, ((1 - vv.y) / 2) * VH - y);
    if (d < bd) {
      bd = d;
      b = o;
    }
  }
  follow(b === fol ? null : b);
}
function follow(o) {
  fol = o;
  tz = 1;
  if (!o) {
    card.style.visibility = 'hidden';
    tp = VIEW[mode][1];
    tz = VIEW[mode][2];
    return;
  }
  tp = 0.24;
  card.innerHTML =
    `<b>${o.s.name}</b><small>${o.s.info}<br>voorbeeldgenen</small>` +
    o.s.g.map(([n, v]) => `<p>${n}<i style="--v:${cl(v + ((o.i % 5) - 2) * 3, 3, 99)}%"></i></p>`).join('');
  card.style.visibility = 'visible';
}
function camera(snap) {
  const k = snap ? 1 : 0.09;
  yaw += (ty - yaw) * k;
  pit += (tp - pit) * k;
  zoom += (tz - zoom) * k;
  fk += ((fol ? 1 : 0) - fk) * (snap ? 1 : 0.06);
  const a = cam.aspect,
    fov = 30,
    half = Math.tan((fov * Math.PI) / 360),
    fit = mode === 0 ? 10.3 : 9.3,
    far = Math.max((a < 1 ? fit * (mode ? 0.88 : 0.95) : fit) / (half * a), (9.6 / half) * 0.92) * zoom,
    ff = fol ? { x: fol.x, y: fol.y + fol.sz * (fol.key === 'stelt' ? 1.5 : 0.7), z: fol.z } : { x: 0, y: mode === 0 ? 0.1 : 0.5, z: 0 };
  tgt.x += (ff.x - tgt.x) * (snap ? 1 : 0.1);
  tgt.y += (ff.y - tgt.y) * (snap ? 1 : 0.1);
  tgt.z += (ff.z - tgt.z) * (snap ? 1 : 0.1);
  const near = (fol ? fol.sz : 0.7) * (a < 1 ? 12.5 : 8.5) * zoom,
    d = Math.exp(mix(Math.log(far), Math.log(near), fk));
  cam.fov = fov;
  cam.near = Math.max(0.3, d * 0.12);
  cam.far = 420;
  cam.position.set(tgt.x + Math.sin(yaw) * Math.cos(pit) * d, tgt.y + Math.sin(pit) * d, tgt.z + Math.cos(yaw) * Math.cos(pit) * d);
  const g = Math.hypot(cam.position.x, cam.position.z) < RAD ? H(cam.position.x, cam.position.z) : -1;
  cam.position.y = Math.max(cam.position.y, Math.max(g, 0) + 0.3);
  cam.lookAt(tgt);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  P.nf.value.set(cam.near, cam.far);
  P.tf.value.set(half * a, half);
  U.uCut.value.set(tgt.x, tgt.y, tgt.z, fk);
  P.foc.value = d * mix(0.985, 1, fk);
  P.ap.value = STY[mode].ap * mix(1, 0.5, fk);
  spores.material.uniforms.px.value = P.rs.value.y / half / 2;
}

/* ---------- notes in the field book ---------- */
const NOTE = {
    blauwrug: ['Blauwrug', 'graast in kuddes'],
    bijter: ['Moerasbijter', '6 poten! houd afstand'],
    stelt: ['Stelthals', 'nek groeit elke generatie'],
    hopper: ['Pluishopper', 'overal waar gras is'],
    zweef: ['Zweefrog', 'landt nooit?'],
  },
  seen = {};
function notes() {
  og.clearRect(0, 0, ov.width, ov.height);
  if (mode !== 3) return;
  og.save();
  og.scale(2, 2);
  og.textAlign = 'center';
  og.fillStyle = '#3a2a24';
  const f = s => `700 ${s}px Caveat,"Segoe Print",cursive`;
  if (fk < 0.3) {
    og.font = f(Math.min(44, VW * 0.1));
    og.fillText('Eiland 1', VW / 2, VH * 0.1);
    og.font = f(Math.min(24, VW * 0.056));
    og.fillText('dag 214, licht bewolkt, wind uit het westen', VW / 2, VH * 0.1 + 28);
    const slots =
      VW < 700
        ? { zweef: [0.26, 0.225], stelt: [0.76, 0.235], blauwrug: [0.21, 0.785], hopper: [0.5, 0.835], bijter: [0.79, 0.785] }
        : { zweef: [0.2, 0.24], stelt: [0.82, 0.28], blauwrug: [0.13, 0.72], hopper: [0.4, 0.9], bijter: [0.86, 0.74] };
    for (const [k, [a, b]] of Object.entries(slots)) {
      let o = seen[k];
      if (!o) {
        let bd = 1e9;
        for (const q of herd)
          if (q.key === k) {
            vv.set(q.x, q.y + 0.5, q.z).project(cam);
            const d = Math.hypot((vv.x + 1) / 2 - a, (1 - vv.y) / 2 - b);
            if (d < bd) {
              bd = d;
              o = q;
            }
          }
        seen[k] = o;
      }
      vv.set(o.x, o.y + o.sz * 0.8, o.z).project(cam);
      const x = ((vv.x + 1) / 2) * VW,
        y = ((1 - vv.y) / 2) * VH,
        X = a * VW,
        Y = b * VH,
        dn = Y > y ? -1 : 1;
      og.strokeStyle = '#a3372a';
      og.lineWidth = 1.6;
      og.lineCap = 'round';
      const y0 = Y + (dn > 0 ? 24 : -22),
        an = Math.atan2(y - y0, x - X),
        ex = x - Math.cos(an) * 11,
        ey = y - Math.sin(an) * 11;
      og.beginPath();
      og.moveTo(X, y0);
      og.quadraticCurveTo((X + x) / 2 + 14, (y0 + y) / 2, ex, ey);
      og.stroke();
      og.beginPath();
      og.moveTo(ex - Math.cos(an - 0.5) * 8, ey - Math.sin(an - 0.5) * 8);
      og.lineTo(ex, ey);
      og.lineTo(ex - Math.cos(an + 0.5) * 8, ey - Math.sin(an + 0.5) * 8);
      og.stroke();
      og.fillStyle = '#a3372a';
      og.font = f(25);
      og.fillText(NOTE[k][0], X, Y);
      og.fillStyle = '#3a2a24';
      og.font = f(17);
      og.fillText(NOTE[k][1], X, Y + 17);
    }
  }
  og.restore();
}

/* ---------- frame ---------- */
let fr = 0;
function draw(t, dt) {
  U.uT.value = t;
  live(dt, t);
  if (fr++ % 2 === 0) R.shadowMap.needsUpdate = true;
  R.setRenderTarget(rtM);
  R.render(S, cam);
  if (mode < 3 || 1) {
    pass(aoM, rA);
    pass(aoB, rB);
  }
  if (P.bk.value) {
    const g = blM.uniforms,
      w = 1.5 / b1.width,
      h = 1.5 / b1.height;
    g.t.value = rtM.texture;
    g.th.value = STY[mode].th;
    g.d.value.set(w, 0);
    pass(blM, b2);
    g.th.value = 0;
    g.t.value = b2.texture;
    g.d.value.set(0, h);
    pass(blM, b1);
    g.t.value = b1.texture;
    g.d.value.set(w * 2.6, 0);
    pass(blM, b2);
    g.t.value = b2.texture;
    g.d.value.set(0, h * 2.6);
    pass(blM, b1);
  }
  pass(mixM, rC);
  pass(outM, null);
  notes();
}
await Promise.race([
  new FontFace('Caveat', 'url(https://cdn.jsdelivr.net/npm/@fontsource/caveat@6.0.0/files/caveat-latin-700-normal.woff2)', {
    weight: '700',
  })
    .load()
    .then(f => document.fonts.add(f))
    .catch(() => 0),
  new Promise(r => setTimeout(r, 2500)),
]);
size();
setMode(+Q.get('m') || 0);
addEventListener('resize', size);
document.getElementById('msg').remove();
if (Q.has('shot')) {
  for (let i = 0; i < 90; i++) live(1 / 20, i / 20);
  if (Q.get('y')) ty = +Q.get('y');
  if (Q.get('f')) {
    follow(herd.filter(o => o.key === Q.get('f'))[+Q.get('i') || 0]);
    if (Q.get('y')) ty = fol.a + +Q.get('y');
  }
  if (Q.get('p')) tp = +Q.get('p');
  if (Q.get('z')) tz = +Q.get('z');
  camera(1);
  draw(4.5, 1 / 60);
  window.ready = 1;
} else {
  let last = 0,
    slow = 0,
    n = 0;
  for (let i = 0; i < 40; i++) live(1 / 20, 0);
  camera(1);
  const loop = ms => {
    const dt = Math.min((ms - last) / 1000, 0.06);
    if (n++ > 20 && ms - last < 400) {
      slow = slow * 0.95 + (ms - last) * 0.05;
      if (n > 80 && slow > 36 && scale > 0.7) {
        scale *= 0.8;
        size();
        n = 0;
        slow = 0;
      }
    }
    last = ms;
    if (!pts.size && !fol && !still) ty += dt * 0.035;
    camera();
    draw(ms / 1000, still ? dt * 0.4 : dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
