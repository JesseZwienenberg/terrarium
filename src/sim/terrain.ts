import type { IslandDef } from '../contracts/index.ts';
import { MID, N, NC, R } from '../contracts/index.ts';
import { clamp, fbm, lerp, smooth, vnoise } from './math.ts';

function segDist(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const ux = bx - ax,
    uy = by - ay,
    t = clamp(((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy + 1e-9));
  const dx = x - ax - ux * t,
    dy = y - ay - uy * t;
  return Math.sqrt(dx * dx + dy * dy);
}
export interface Land {
  h: Float32Array;
  springs: Int32Array;
  inside: Uint8Array;
  fertile: Float32Array;
}
export function makeLand(d: IslandDef, seed: number): Land {
  const h = new Float32Array(NC),
    inside = new Uint8Array(NC),
    fertile = new Float32Array(NC),
    s = seed & 0xffff;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const c = y * N + x,
        dx = x + 0.5 - MID,
        dy = y + 0.5 - MID;
      inside[c] = dx * dx + dy * dy < R * R ? 1 : 0;
      let v = d.base + (fbm(x * 0.1 + 5, y * 0.1 + 2, s) - 0.46) * d.rough;
      for (const [px, py, r, ph] of d.peaks) {
        const q = ((x - px) * (x - px) + (y - py) * (y - py)) / (r * r),
          m = 1 / (1 + q * q * 2.2 + q),
          e = fbm(x * 0.17 + 3, y * 0.17, s + 9) * 2 - 0.95,
          rg = 1 - (e < 0 ? -e : e);
        v += ph * m * (0.62 + 0.6 * rg * rg);
      }
      for (const [ax, ay, bx, by, rh] of d.ridges) {
        const q = segDist(x, y, ax, ay, bx, by) + (vnoise(x * 0.3, y * 0.3, s + 4) - 0.5) * 2;
        v += rh * (1 - smooth(1.2, 5, q));
      }
      for (const [bx, by, rx, ry, dep] of d.bays) {
        const q = Math.sqrt(((x - bx) / rx) * ((x - bx) / rx) + ((y - by) / ry) * ((y - by) / ry));
        v = lerp(-dep + fbm(x * 0.3, y * 0.3, s + 7) * 0.6, v, smooth(0.55, 1.05, q));
      }
      h[c] = v;
      fertile[c] = 0.45 + 0.5 * vnoise(x * 0.14 + 40, y * 0.14, s + 21) + 0.2 * vnoise(x * 0.4, y * 0.4, s + 22);
    }
  // valleys: a monotone bed along each river line
  const springs: number[] = [];
  for (const line of d.rivers) {
    const [sx, sy] = line[0];
    let bed = h[sy * N + sx] - 0.15;
    const L = line.length - 1;
    const at = (x: number, y: number) => {
      let best = 1e9,
        u = 0;
      for (let i = 0; i < L; i++) {
        const [ax, ay] = line[i],
          [bx, by] = line[i + 1];
        const ux = bx - ax,
          uy = by - ay,
          t = clamp(((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy));
        const ex = x - ax - ux * t,
          ey = y - ay - uy * t,
          q = Math.sqrt(ex * ex + ey * ey);
        if (q < best) {
          best = q;
          u = (i + t) / L;
        }
      }
      return [best, u];
    };
    bed = Math.min(bed, 1.5);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const wob = (vnoise(x * 0.35, y * 0.35, s + 31) - 0.5) * 1.4,
          [q0, u] = at(x + wob, y - wob);
        if (q0 > 5) continue;
        const c = y * N + x,
          target = lerp(bed, -0.12, u),
          k = 1 - smooth(0.9, 4.2, q0);
        if (h[c] > target || q0 < 2) h[c] = lerp(h[c], target + 0.1 * q0 * q0, k);
      }
    springs.push(sy * N + sx);
  }
  return { h, springs: Int32Array.from(springs), inside, fertile };
}
