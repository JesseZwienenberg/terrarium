// Grows a body from genes: one continuous skin (a smooth blend of tapered limbs, meshed by surface nets) plus eyes, ears,
// horn and membranes. No Three.js here, so it also runs in Node and in workers.
import { G } from '../contracts/index.ts';
import { legCount } from '../sim/body.ts';

/** part ids, read by the shader */
export const PART = { skin: 0, eye: 1, pupil: 2, horn: 3, fin: 4, shine: 5, mouth: 6 } as const;
export interface BodyMesh {
  pos: Float32Array;
  nor: Float32Array;
  /** u along the body, v belly..back, part, shade */ skin: Float32Array;
  /** hip height, phase, swing, wing */ limb: Float32Array;
  index: Uint32Array;
  height: number;
  length: number;
  hip: number;
  head: [number, number, number];
  eye: [number, number, number];
  legs: number;
  radius: number;
}
type V = [number, number, number];
interface Prim {
  a: V;
  b: V;
  ra: number;
  rb: number;
  k: number;
  zs: number;
  leg: number;
  hip: V;
  u0: number;
  u1: number;
  ys: number;
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t,
  cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  ss = (a: number, b: number, x: number) => {
    x = cl((x - a) / (b - a));
    return x * x * (3 - 2 * x);
  };

export interface Plan {
  prims: Prim[];
  spine: { p: V; r: number }[];
  head: V;
  hr: number;
  hip: number;
  legs: number;
  bodyR: number;
  L: number;
  neckTop: V;
  dir: V;
  snoutTip: V;
  bbox: [V, V];
  legX: number[];
}
export function plan(g: Uint8Array | number[]): Plan {
  const q = (k: number) => g[k] / 255,
    size = q(G.size),
    el = q(G.elong),
    nk = q(G.neck),
    ll = q(G.legLen),
    tail = q(G.tail),
    jaw = q(G.jaws),
    diet = q(G.diet),
    web = q(G.web),
    arm = q(G.armour),
    sn = q(G.snout),
    fur = q(G.fur),
    gl = q(G.glide);
  const legs = legCount(g[G.legs]),
    cute = 1 - 0.6 * size,
    round = (1 - el) * (0.45 + 0.55 * fur) * (1 - 0.55 * size) * (1 - 0.5 * nk);
  const L = (0.82 + 1.0 * el) * (1 - 0.42 * round) + (legs > 4 ? 0.12 * (legs - 4) : 0),
    R = (0.36 + 0.06 * size + 0.07 * arm + 0.06 * fur) * (1 + 0.24 * round) * (1 - 0.22 * el) * (legs === 0 ? 0.72 : 1);
  const hip = legs === 0 ? R * 0.88 : R * 0.72 + 0.12 + 0.88 * ll * (legs > 4 ? 0.7 : 1),
    up = legs === 2 ? 0.42 : 0.04 + 0.16 * nk;
  const P: Prim[] = [],
    spine: Plan['spine'] = [];
  const prim = (a: V, b: V, ra: number, rb: number, k = 0.12, o: Partial<Prim> = {}) => {
    P.push({ a, b, ra, rb, k, zs: 1, leg: -1, hip: [0, 0, 0], u0: 0.5, u1: 0.5, ys: 1, ...o });
  };
  // torso, tail to chest. Belly sags a little on grazers, chest is deep on runners.
  const pel: V = [-L * 0.5, hip - (legs === 2 ? 0.02 : 0), 0],
    che: V = [L * 0.42, hip + up * L * 0.55, 0],
    mid: V = [-L * 0.03, (pel[1] + che[1]) / 2 - 0.03 * (1 - diet) - 0.02 + 0.07 * arm, 0];
  const rp = R * (0.86 + 0.14 * ll),
    rm = R * mix(1.08, 0.86, ll * 0.6 + diet * 0.3),
    rc = R * (0.88 + 0.22 * diet * jaw),
    zw = mix(1.0, 0.9, web);
  // tail
  const tl = 0.16 + 1.35 * tail * (legs === 0 ? 1.25 : 1),
    tr = R * (0.46 + 0.22 * tail + 0.42 * fur * tail) * (legs === 0 ? 1.35 : 1),
    t1: V = [pel[0] - rp * 0.55 - tl * 0.35, mix(pel[1], legs === 0 ? R * 0.5 : hip * 0.86 + 0.06, 0.6), 0],
    t2: V = [pel[0] - rp * 0.55 - tl * 0.72, legs === 0 ? R * 0.32 : mix(pel[1], hip * 0.6, 0.7) + 0.05, 0],
    t3: V = [pel[0] - rp * 0.55 - tl, legs === 0 ? R * 0.22 : mix(pel[1], hip * 0.62, 0.8) + 0.16 * tail, 0];
  prim(t3, t2, 0.035 + 0.02 * tail, tr * (0.42 + 0.45 * fur * tail), 0.06, { u0: 0, u1: 0.08 });
  prim(t2, t1, tr * (0.42 + 0.45 * fur * tail), tr * 0.78, 0.09, { u0: 0.08, u1: 0.17, zs: web > 0.5 ? 1.35 : 1 });
  prim(t1, pel, tr * 0.8, rp * 0.92, 0.16, { u0: 0.17, u1: 0.3 });
  prim(pel, mid, rp, rm, 0.18, { zs: zw, u0: 0.3, u1: 0.46 });
  prim(mid, che, rm, rc, 0.18, { zs: zw, u0: 0.46, u1: 0.62 });
  // neck and head
  const nl = 0.1 + 1.25 * nk * nk + 0.3 * nk,
    lean = mix(0.95, 0.42, ss(0.15, 0.75, nk)) * (legs === 2 ? 0.55 : 1),
    nx = Math.sin(lean),
    ny = Math.cos(lean),
    hr = (0.185 + 0.17 * cute + 0.06 * jaw) * (1 - 0.2 * nk);
  const n0: V = [che[0] + rc * 0.45, che[1] + rc * 0.42, 0],
    top: V = [n0[0] + nx * nl, n0[1] + ny * nl, 0],
    n1: V = [mix(n0[0], top[0], 0.5) + 0.1 * nk, mix(n0[1], top[1], 0.5) - 0.02, 0];
  prim(che, n0, rc * 0.92, mix(rc * 0.8, hr * 0.8, ss(0, 0.5, nk)), 0.18, { u0: 0.62, u1: 0.68 });
  prim(n0, n1, mix(rc * 0.78, hr * 0.74, ss(0, 0.5, nk)), hr * mix(0.92, 0.62, nk), 0.12, { u0: 0.68, u1: 0.75 });
  const head: V = [top[0] + hr * 0.45, top[1] + hr * 0.3, 0];
  prim(n1, head, hr * mix(0.92, 0.6, nk), hr * 0.86, 0.12, { u0: 0.75, u1: 0.84 });
  prim(head, [head[0] + hr * 0.3, head[1] + 0.005, 0], hr, hr * 0.92, 0.08, { zs: 0.94, u0: 0.86, u1: 0.9 });
  const sl = hr * (0.55 + 0.95 * sn + 0.75 * jaw),
    drop = hr * (0.36 + 0.12 * (1 - diet)),
    tip: V = [head[0] + hr * 0.35 + sl, head[1] - drop, 0],
    w = mix(0.62, 0.44, sn) + 0.12 * jaw;
  prim([head[0] + hr * 0.35, head[1] - hr * 0.16, 0], tip, hr * 0.74, hr * w * (diet > 0.5 ? 0.78 : 1), 0.1, {
    zs: 0.92 - 0.12 * web,
    u0: 0.9,
    u1: 1,
  });
  if (jaw > 0.25)
    prim(
      [head[0] + hr * 0.1, head[1] - hr * 0.52, 0],
      [tip[0] - sl * 0.12, tip[1] - hr * 0.34, 0],
      hr * (0.34 + 0.3 * jaw),
      hr * (0.18 + 0.2 * jaw),
      0.05,
      { u0: 0.9, u1: 0.99 },
    );
  // legs: pairs along the body; six and eight legs splay outwards
  const pairs = legs / 2,
    legX: number[] = [],
    lr = (0.088 + 0.05 * size + 0.025 * arm + 0.015 * fur) * (legs === 2 ? 1.35 : legs > 4 ? 0.78 : 1) * (1 - 0.25 * ll),
    splay = legs > 4 ? 0.34 + 0.2 * ll : 0.02;
  for (let i = 0; i < pairs; i++) {
    const f = pairs === 1 ? 0.42 : i / (pairs - 1),
      x = mix(pel[0] + 0.02, che[0] - 0.03, f),
      by = mix(pel[1], che[1], f),
      r = mix(rp, rc, f),
      hz = r * 0.62 * zw,
      H: V = [x, by - r * 0.15, hz],
      back = f < 0.5 ? -1 : 1;
    const fz = hz + splay + 0.03,
      kn: V =
        legs > 4
          ? [x + (f - 0.5) * 0.34, by + 0.08 + 0.16 * ll, hz + splay * 0.72]
          : [x + (legs === 2 ? 0.16 : back * -0.0 + (f < 0.5 ? 0.11 : -0.03)), by * 0.52, hz + 0.02],
      an: V = [x + (legs > 4 ? (f - 0.5) * 0.5 : f < 0.5 ? -0.07 : 0.02), 0.13 + 0.03 * size, fz],
      ft: V = [an[0] + 0.07 + 0.07 * web, 0.045 + lr * 0.25, fz + 0.02 * web];
    const o = { leg: i, hip: H, u0: 0.4 + 0.2 * f, u1: 0.4 + 0.2 * f };
    legX.push(x);
    prim(H, kn, lr * (legs > 4 ? 1.1 : 1.75), lr * 1.02, 0.09, o);
    prim(kn, an, lr * 1.02, lr * 0.66, 0.05, o);
    prim(an, ft, lr * 0.72, lr * (0.85 + 0.2 * web), 0.05, { ...o, zs: 1 / (1.15 + 1.3 * web), ys: 1.25 });
  }
  if (legs === 2) {
    const x = che[0] + 0.02;
    prim([x, che[1] - rc * 0.1, rc * 0.7], [x + 0.13, che[1] - rc * 0.75, rc * 0.85], lr * 0.6, lr * 0.4, 0.06, { u0: 0.6, u1: 0.6 });
  }
  // armour: a row of low domes along the back, part of the skin
  if (arm > 0.22) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1),
        x = mix(pel[0] - rp * 0.2, che[0] + rc * 0.1, f),
        y = mix(pel[1], che[1], f) + mix(rp, rc, f) * 0.62,
        r = R * (0.44 + 0.16 * Math.sin(f * 3.1)) * (0.75 + 0.5 * arm);
      prim([x, y, 0], [x + 0.02, y, 0], r, r, 0.02 + 0.02 * (1 - arm), { zs: 0.72, u0: 0.3 + 0.3 * f, u1: 0.3 + 0.3 * f });
    }
  }
  spine.push(
    { p: t3, r: 0.04 },
    { p: t2, r: tr * 0.42 },
    { p: t1, r: tr * 0.8 },
    { p: pel, r: rp },
    { p: mid, r: rm },
    { p: che, r: rc },
    { p: n0, r: mix(rc * 0.8, hr * 0.75, ss(0, 0.5, nk)) },
    { p: n1, r: hr * mix(0.92, 0.62, nk) },
    { p: head, r: hr },
  );
  let lo: V = [9, 9, 9],
    hi: V = [-9, -9, -9];
  for (const p of P)
    for (const [e, r] of [
      [p.a, p.ra],
      [p.b, p.rb],
    ] as [V, number][]) {
      lo = [Math.min(lo[0], e[0] - r), Math.min(lo[1], e[1] - r), 0];
      hi = [Math.max(hi[0], e[0] + r), Math.max(hi[1], e[1] + r / p.ys), Math.max(hi[2], e[2] + r / p.zs)];
    }
  void gl;
  return {
    prims: P,
    spine,
    head,
    hr,
    hip,
    legs,
    bodyR: R,
    L,
    neckTop: top,
    dir: [nx, ny, 0],
    snoutTip: tip,
    bbox: [
      [lo[0] - 0.08, -0.06, -hi[2] - 0.08],
      [hi[0] + 0.08, hi[1] + 0.08, hi[2] + 0.08],
    ],
    legX,
  };
}

const OUT = { d: 0, u: 0, leg: 0, legW: 0 };
function field(P: Prim[], x: number, y: number, z: number, full: boolean): number {
  if (z < 0) z = -z;
  let d = 9,
    bd = 9,
    u = 0.5,
    ld = 9,
    leg = -1;
  for (let i = 0; i < P.length; i++) {
    const p = P[i],
      a = p.a,
      b = p.b,
      bx = b[0] - a[0],
      by = b[1] - a[1],
      bz = b[2] - a[2],
      px = x - a[0],
      py = y - a[1],
      pz = z - a[2],
      t = cl((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-9));
    const ex = px - bx * t,
      ey = (py - by * t) * p.ys,
      ez = (pz - bz * t) * p.zs,
      e = Math.sqrt(ex * ex + ey * ey + ez * ez) - (p.ra + (p.rb - p.ra) * t),
      h = Math.max(p.k - Math.abs(d - e), 0) / p.k;
    d = Math.min(d, e) - h * h * p.k * 0.25;
    if (full) {
      if (p.leg >= 0) {
        if (e < ld) {
          ld = e;
          leg = p.leg;
        }
      } else if (e < bd) {
        bd = e;
        u = p.u0 + (p.u1 - p.u0) * t;
      }
    }
  }
  if (full) {
    OUT.d = d;
    OUT.u = u;
    OUT.leg = leg;
    OUT.legW = leg < 0 ? 0 : ss(-0.03, 0.09, bd - ld);
  }
  return d;
}

export function growBody(g: Uint8Array | number[], detail: 'far' | 'low' | 'mid' | 'high' = 'low'): BodyMesh {
  const pl = plan(g),
    P = pl.prims,
    q = (k: number) => g[k] / 255,
    [lo, hi] = pl.bbox,
    cell = detail === 'far' ? 0.15 : detail === 'low' ? 0.105 : detail === 'mid' ? 0.07 : 0.042;
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1,
    ny = Math.ceil((hi[1] - lo[1]) / cell) + 1,
    hz = Math.ceil(hi[2] / cell),
    nz = hz * 2 + 1,
    z0 = -hz * cell,
    F = new Float32Array(nx * ny * nz),
    id = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  for (let k = 0; k <= hz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const v = field(P, lo[0] + i * cell, lo[1] + j * cell, k * cell, false);
        F[id(i, j, hz + k)] = v;
        F[id(i, j, hz - k)] = v;
      }
  const pos: number[] = [],
    nor: number[] = [],
    skin: number[] = [],
    limb: number[] = [],
    ix: number[] = [],
    vi = new Int32Array(nx * ny * nz).fill(-1),
    C = [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [0, 0, 1],
      [1, 0, 1],
      [0, 1, 1],
      [1, 1, 1],
    ],
    ED = [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [0, 2],
      [1, 3],
      [4, 6],
      [5, 7],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ],
    e = 0.012;
  const spine = pl.spine,
    backY = (x: number) => {
      for (let i = 0; i + 1 < spine.length; i++)
        if (x <= spine[i + 1].p[0] || i === spine.length - 2) {
          const a = spine[i],
            b = spine[i + 1],
            t = cl((x - a.p[0]) / (b.p[0] - a.p[0] + 1e-6));
          return [mix(a.p[1], b.p[1], t), mix(a.r, b.r, t)];
        }
      return [spine[0].p[1], spine[0].r];
    };
  const gait = (leg: number, side: number) => {
    const n = pl.legs / 2;
    return n === 1 ? (side > 0 ? 0 : Math.PI) : Math.PI * ((leg + (side > 0 ? 0 : 1)) % 2) + leg * 0.35;
  };
  for (let k = 0; k + 1 < nz; k++)
    for (let j = 0; j + 1 < ny; j++)
      for (let i = 0; i + 1 < nx; i++) {
        let m = 0;
        const v = [0, 0, 0, 0, 0, 0, 0, 0];
        for (let c = 0; c < 8; c++) {
          v[c] = F[id(i + C[c][0], j + C[c][1], k + C[c][2])];
          if (v[c] < 0) m |= 1 << c;
        }
        if (m === 0 || m === 255) continue;
        let sx = 0,
          sy = 0,
          sz = 0,
          n = 0;
        for (const [a, b] of ED)
          if (v[a] < 0 !== v[b] < 0) {
            const t = v[a] / (v[a] - v[b]);
            sx += mix(C[a][0], C[b][0], t);
            sy += mix(C[a][1], C[b][1], t);
            sz += mix(C[a][2], C[b][2], t);
            n++;
          }
        let x = lo[0] + (i + sx / n) * cell,
          y = lo[1] + (j + sy / n) * cell,
          z = z0 + (k + sz / n) * cell,
          gx = 0,
          gy = 1,
          gz = 0;
        for (let r = 0; r < 2; r++) {
          const d = field(P, x, y, z, false);
          gx = field(P, x + e, y, z, false) - field(P, x - e, y, z, false);
          gy = field(P, x, y + e, z, false) - field(P, x, y - e, z, false);
          gz = field(P, x, y, z + e, false) - field(P, x, y, z - e, false);
          const l = Math.hypot(gx, gy, gz) || 1;
          gx /= l;
          gy /= l;
          gz /= l;
          if (r === 0) {
            const s = cl(d, -cell * 0.6, cell * 0.6);
            x -= gx * s;
            y -= gy * s;
            z -= gz * s;
          }
        }
        field(P, x, y, z, true);
        const [by, br] = backY(x),
          lw = OUT.legW,
          vback = cl((y - by) / (br * 2) + 0.5),
          side = z >= 0 ? 1 : -1;
        y = Math.max(y, 0.004);
        vi[id(i, j, k)] = pos.length / 3;
        pos.push(x, y, z);
        nor.push(gx, gy, gz);
        const occ = cl(0.62 + 0.38 * ss(-0.9, 0.3, gy) + 0.1 * y);
        skin.push(OUT.u, mix(vback, 0.45, lw * 0.7), PART.skin, occ);
        const hipP = OUT.leg >= 0 ? P.find(p => p.leg === OUT.leg)!.hip : [0, 0, 0];
        limb.push(hipP[1], OUT.leg >= 0 ? gait(OUT.leg, side) : 0, lw, 0);
      }
  for (let k = 1; k + 1 < nz; k++)
    for (let j = 1; j + 1 < ny; j++)
      for (let i = 1; i + 1 < nx; i++) {
        const s = F[id(i, j, k)] < 0;
        const quad = (a: number, b: number, c: number, d: number, f: boolean) => {
          if (a < 0 || b < 0 || c < 0 || d < 0) return;
          if (f) ix.push(a, b, c, a, c, d);
          else ix.push(a, c, b, a, d, c);
        };
        if (s !== F[id(i + 1, j, k)] < 0) quad(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)], s);
        if (s !== F[id(i, j + 1, k)] < 0) quad(vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], vi[id(i, j, k - 1)], s);
        if (s !== F[id(i, j, k + 1)] < 0) quad(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)], s);
      }
  /* ---- parts that are not skin ---- */
  const hiD = detail === 'high',
    add = (
      ps: V[],
      ns: V[],
      tris: number[],
      part: number,
      u: number | ((p: V) => [number, number]),
      shade = 1,
      wing = 0,
      limbs?: [number, number, number],
    ) => {
      const b = pos.length / 3;
      ps.forEach((p, i) => {
        pos.push(...p);
        nor.push(...ns[i]);
        const uv = typeof u === 'number' ? [u, 0.8] : u(p);
        skin.push(uv[0], uv[1], part, shade);
        if (limbs) limb.push(...limbs, wing);
        else limb.push(0, 0, 0, wing);
      });
      for (const t of tris) ix.push(b + t);
    };
  const ball = (c: V, r: V, part: number, u: number, seg = hiD ? 14 : 7) => {
    const ps: V[] = [],
      ns: V[] = [],
      t: number[] = [],
      rg = Math.max(4, seg >> 1);
    for (let i = 0; i <= rg; i++)
      for (let j = 0; j <= seg; j++) {
        const a = (i / rg) * Math.PI,
          b = (j / seg) * Math.PI * 2,
          n: V = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
        ps.push([c[0] + n[0] * r[0], c[1] + n[1] * r[1], c[2] + n[2] * r[2]]);
        ns.push(n);
        if (i && j) {
          const p = i * (seg + 1) + j;
          t.push(p - seg - 2, p - seg - 1, p, p - seg - 2, p, p - 1);
        }
      }
    add(ps, ns, t, part, u);
  };
  const cone = (b: V, d: V, len: number, r: number, part: number, u: number, seg = hiD ? 8 : 4, bend = 0) => {
    const l = Math.hypot(...d) || 1,
      w: V = [d[0] / l, d[1] / l, d[2] / l],
      s: V = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
      a: V = [w[1] * s[2] - w[2] * s[1], w[2] * s[0] - w[0] * s[2], w[0] * s[1] - w[1] * s[0]],
      al = Math.hypot(...a);
    a[0] /= al;
    a[1] /= al;
    a[2] /= al;
    const c: V = [w[1] * a[2] - w[2] * a[1], w[2] * a[0] - w[0] * a[2], w[0] * a[1] - w[1] * a[0]];
    const ps: V[] = [],
      ns: V[] = [],
      t: number[] = [],
      rows = bend && hiD ? 5 : 2;
    for (let i = 0; i <= rows; i++) {
      const f = i / rows,
        rr = r * (1 - f) ** 0.8,
        off = bend * f * f * len;
      for (let j = 0; j <= seg; j++) {
        const h = (j / seg) * Math.PI * 2,
          x = Math.cos(h),
          y = Math.sin(h),
          n: V = [a[0] * x + c[0] * y, a[1] * x + c[1] * y, a[2] * x + c[2] * y];
        ps.push([b[0] + w[0] * len * f + n[0] * rr - off, b[1] + w[1] * len * f + n[1] * rr, b[2] + w[2] * len * f + n[2] * rr]);
        ns.push(n);
        if (i && j) {
          const p = i * (seg + 1) + j;
          t.push(p - seg - 2, p, p - seg - 1, p - seg - 2, p - 1, p);
        }
      }
    }
    add(ps, ns, t, part, u);
  };
  /** a soft two-sided sheet from a grid of points */
  const sheet = (
    rows: number,
    cols: number,
    f: (a: number, b: number) => V,
    part: number,
    u: (p: V) => [number, number],
    wing = 0,
    lm?: [number, number, number],
  ) => {
    const ps: V[] = [],
      t: number[] = [];
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        ps.push(f(i / rows, j / cols));
        if (i && j) {
          const p = i * (cols + 1) + j;
          t.push(p - cols - 2, p, p - cols - 1, p - cols - 2, p - 1, p);
        }
      }
    const ns: V[] = ps.map((_, p) => {
      const i = Math.floor(p / (cols + 1)),
        j = p % (cols + 1),
        a = ps[Math.min(rows, i + 1) * (cols + 1) + j],
        b = ps[Math.max(0, i - 1) * (cols + 1) + j],
        c = ps[i * (cols + 1) + Math.min(cols, j + 1)],
        d = ps[i * (cols + 1) + Math.max(0, j - 1)],
        x: V = [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
        y: V = [c[0] - d[0], c[1] - d[1], c[2] - d[2]],
        n: V = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]],
        l = Math.hypot(...n) || 1;
      return [n[0] / l, n[1] / l, n[2] / l];
    });
    add(
      ps.map((p, i) => [p[0] + ns[i][0] * 0.007, p[1] + ns[i][1] * 0.007, p[2] + ns[i][2] * 0.007] as V),
      ns,
      t,
      part,
      u,
      1,
      wing,
      lm,
    );
    const back = ns.map(n => [-n[0], -n[1], -n[2]] as V),
      tb: number[] = [];
    for (let i = 0; i < t.length; i += 3) tb.push(t[i], t[i + 2], t[i + 1]);
    add(
      ps.map((p, i) => [p[0] - ns[i][0] * 0.007, p[1] - ns[i][1] * 0.007, p[2] - ns[i][2] * 0.007] as V),
      back,
      tb,
      part,
      u,
      0.9,
      wing,
      lm,
    );
  };
  const { head, hr } = pl,
    ey = q(G.eyes),
    noct = q(G.nocturnal),
    er = hr * (0.2 + 0.28 * ey + 0.08 * noct) * (1.12 - 0.25 * q(G.size)),
    surf = (x: number, y: number, dz: number): V => {
      let z = 0;
      for (let k = 0; k < 40 && field(P, x, y, z, false) < 0; k++) z += 0.012;
      return [x, y, z + dz];
    };
  const exx = head[0] + hr * (0.36 - 0.12 * ey),
    eyy = head[1] + hr * (0.24 + 0.12 * ey),
    eC = surf(exx, eyy, -er * 0.34);
  if (ey > 0.06)
    for (const s of [-1, 1]) {
      ball([eC[0], eC[1], s * eC[2]], [er, er, er], PART.eye, 0.9);
      ball(
        [eC[0] + er * 0.36, eC[1] + er * 0.06, s * (eC[2] + er * 0.42)],
        [er * (0.6 + 0.12 * noct), er * 0.72, er * 0.6],
        PART.pupil,
        0.9,
      );
      ball([eC[0] + er * 0.72, eC[1] + er * 0.42, s * (eC[2] + er * 0.78)], [er * 0.2, er * 0.2, er * 0.2], PART.shine, 0.9, hiD ? 8 : 4);
    }
  if (hiD)
    for (const s of [-1, 1])
      ball([pl.snoutTip[0] + hr * 0.36, pl.snoutTip[1] + hr * 0.16, s * hr * 0.17], [hr * 0.06, hr * 0.05, hr * 0.05], PART.pupil, 1, 6);
  // ears: cupped leaves; big ones droop
  const ea = q(G.ears),
    fr = q(G.fur);
  if (ea > 0.14) {
    const el = hr * (0.5 + 2.1 * ea * ea + 0.7 * ea),
      ew = hr * (0.36 + 0.5 * ea);
    for (const s of [-1, 1])
      sheet(
        hiD ? 9 : 4,
        hiD ? 6 : 2,
        (a, b) => {
          const w = Math.sin(Math.min(1, a * 0.94 + 0.12) * Math.PI) ** 0.75 * ew,
            c = (b - 0.5) * 2,
            dr = ea > 0.7 ? a * a * (ea - 0.7) * 2.4 : 0;
          return [
            head[0] - hr * 0.28 - a * el * 0.42 + c * w * 0.55 * 0.8,
            head[1] + hr * 0.62 + a * el * (0.9 - dr) - c * c * 0.03,
            s * (hr * 0.42 + a * el * 0.34 + (1 - c * c) * w * -0.3 + dr * el * 0.2),
          ];
        },
        PART.fin,
        p => [0.87, 0.35 + 0.5 * cl((p[1] - head[1]) / (el + hr))],
      );
  }
  const spY = (f: number): { x: number; y: number; r: number } => {
    const x = mix(pl.spine[2].p[0], pl.spine[6].p[0], f);
    let y = 0;
    const [b, r] = backY(x);
    y = b + r * 1.6;
    for (let k = 0; k < 60 && field(P, x, y, 0, false) > 0; k++) y -= 0.02;
    return { x, y, r };
  };
  // crest: on the head, running down the neck when large
  const cr = q(G.crest);
  if (cr > 0.16) {
    const n = hiD ? 14 : 8,
      H = hr * (0.35 + 1.9 * cr);
    sheet(
      n,
      hiD ? 4 : 2,
      (a, b) => {
        const back = a * (0.55 + 1.3 * cr),
          x0 = head[0] + hr * 0.35 - back * hr * 1.5,
          on = back < 0.9 ? head[1] + hr * Math.sqrt(Math.max(0.05, 1 - ((x0 - head[0]) / hr) ** 2)) * 0.96 : 0;
        let y = on || head[1] + hr;
        if (!on) for (let k = 0; k < 80 && field(P, x0, y, 0, false) > 0; k++) y -= 0.025;
        const saw = 0.86 + 0.14 * Math.cos(a * Math.PI * 2 * 5),
          h = Math.sin(Math.min(1, a * 0.93 + 0.07) * Math.PI) ** 0.6 * H * saw;
        return [x0 - b * h * 0.55, y - 0.03 + b * h, 0];
      },
      PART.fin,
      p => [0.86, cl((p[1] - head[1]) / (H + hr))],
    );
  }
  // swimmers grow a tail fin
  const wb = q(G.web),
    ta = q(G.tail);
  if (wb > 0.4 && ta > 0.2) {
    const a = pl.spine[0].p,
      b = pl.spine[1].p,
      H = (0.1 + 0.34 * wb) * (0.6 + 0.6 * ta),
      len = Math.hypot(a[0] - b[0], a[1] - b[1]) + 0.12;
    sheet(
      hiD ? 9 : 4,
      4,
      (f, v) => {
        const x = a[0] - 0.12 + f * len * 1.25,
          y = mix(a[1], b[1], Math.max(0, f * 1.1 - 0.1));
        return [x, Math.max(0.02, y + (v - 0.5) * 2 * H * Math.sin(Math.min(1, f * 0.9 + 0.12) * Math.PI) ** 0.7), 0];
      },
      PART.fin,
      p => [0.04, 0.4 + 0.5 * cl(Math.abs(p[1] - a[1]) / H)],
    );
  }
  // spines along the back
  const sp = q(G.spines);
  if (sp > 0.16) {
    const n = Math.round(4 + 6 * sp);
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1),
        s = spY(f * 0.96),
        h = (0.07 + 0.36 * sp) * (0.55 + 0.6 * Math.sin((f * 0.86 + 0.1) * Math.PI));
      cone([s.x, s.y - 0.03, 0], [-0.5, 1, 0], h, 0.035 + 0.03 * sp, PART.horn, 0.3 + 0.35 * f, hiD ? 7 : 4, 0.18);
      if (sp > 0.5 && hiD)
        for (const z of [-1, 1])
          cone([s.x - 0.04, s.y - s.r * 0.28, z * s.r * 0.6], [-0.4, 0.8, z * 0.8], h * 0.7, 0.03, PART.horn, 0.3 + 0.35 * f, 6, 0.12);
    }
  }
  // teeth or tusks for strong jaws
  const jw = q(G.jaws),
    di = q(G.diet),
    tp = pl.snoutTip;
  if (jw > 0.42) {
    if (di > 0.4) {
      const n = hiD ? 5 : 2;
      for (const s of [-1, 1])
        for (let i = 0; i < n; i++)
          cone(
            [tp[0] + hr * 0.12 - i * hr * 0.2, tp[1] - hr * 0.16, s * hr * (0.2 + 0.05 * i)],
            [0.1, -1, 0.1 * s],
            hr * (0.12 + 0.22 * jw) * (i ? 0.7 : 1),
            hr * 0.06,
            PART.shine,
            1,
            4,
          );
    } else
      for (const s of [-1, 1])
        cone(
          [tp[0] - hr * 0.05, tp[1] - hr * 0.2, s * hr * 0.34],
          [0.9, 0.35, 0.35 * s],
          hr * (0.3 + 0.6 * jw),
          hr * 0.17,
          PART.horn,
          1,
          hiD ? 8 : 5,
          0.12,
        );
  }
  // gliding skin between fore and hind limbs, spread like a cloak
  const gd = q(G.glide);
  if (gd > 0.22) {
    const a0 = pl.spine[3],
      a1 = pl.spine[5],
      W = pl.bodyR * (0.4 + 2.5 * gd);
    for (const s of [-1, 1])
      sheet(
        hiD ? 24 : 8,
        hiD ? 7 : 3,
        (a, b) => {
          const x = mix(a0.p[0] - a0.r * 0.2, a1.p[0] + a1.r * 0.3, a),
            y = mix(a0.p[1], a1.p[1], a) + pl.bodyR * 0.12,
            w =
              pl.bodyR * 0.7 +
              // widest behind the forelimb, drawn in between three ribs, and coming to nothing at both ends
              b * W * Math.sin((0.02 + 0.98 * a) ** 1.35 * Math.PI) ** 0.8 * (1 - 0.3 * b * b * Math.abs(Math.sin(a * Math.PI * 3.5)));
          return [x - b * b * W * 0.22, y - b * b * W * 0.42 + 0.02, s * w];
        },
        PART.fin,
        p => [mix(0.3, 0.6, cl((p[0] - a0.p[0]) / (a1.p[0] - a0.p[0]))), 0.85 - 0.6 * cl(Math.abs(p[2]) / (W + pl.bodyR))],
        s,
      );
  }
  // fur: tufts that break the outline (close-up mesh only; the crowd uses the shader)
  if (fr > 0.3 && (detail === 'mid' || hiD)) {
    let sd = 7;
    const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const base = pos.length / 3,
      count = Math.round((hiD ? 2600 : 300) * (fr - 0.2));
    const nSkin = vi.filter(v => v >= 0).length;
    for (let i = 0; i < count; i++) {
      const v = Math.floor(rnd() * nSkin);
      if (limb[v * 4 + 2] > 0.35 || skin[v * 4] > 0.88 || v >= base) continue;
      const n: V = [nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]],
        p: V = [pos[v * 3] - n[0] * 0.02, pos[v * 3 + 1] - n[1] * 0.02, pos[v * 3 + 2] - n[2] * 0.02],
        b0 = pos.length / 3;
      cone(
        p,
        [n[0] - 1.5, n[1] * 0.7 - 0.45, n[2]],
        (hiD ? 0.8 : 1.15) * (0.06 + 0.13 * fr * (0.6 + 0.6 * rnd())),
        hiD ? 0.034 : 0.05,
        PART.skin,
        skin[v * 4],
        3,
      );
      for (let k = b0; k < pos.length / 3; k++) {
        skin[k * 4 + 1] = skin[v * 4 + 1];
        skin[k * 4 + 3] = skin[v * 4 + 3] * 1.05;
        nor[k * 3] = n[0];
        nor[k * 3 + 1] = n[1];
        nor[k * 3 + 2] = n[2];
      }
    }
  }
  let top = 0,
    rad = 0;
  for (let i = 0; i < pos.length; i += 3) {
    top = Math.max(top, pos[i + 1]);
    rad = Math.max(rad, Math.hypot(pos[i], pos[i + 2]));
  }
  return {
    pos: Float32Array.from(pos),
    nor: Float32Array.from(nor),
    skin: Float32Array.from(skin),
    limb: Float32Array.from(limb),
    index: Uint32Array.from(ix),
    height: top,
    length: hi[0] - lo[0],
    hip: pl.hip,
    head,
    eye: eC,
    legs: pl.legs,
    radius: rad,
  };
}
